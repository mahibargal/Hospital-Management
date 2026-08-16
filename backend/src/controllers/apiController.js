const fs = require('fs');
const path = require('path');
const { query } = require('../config/db');
const QueueService = require('../services/queueService');
const { getLocalDateStr, normalizeTimeValue, isPastDate, isPastSlot, formatDatePart } = QueueService;
const NotificationService = require('../services/notificationService');
const BillingService = require('../services/billingService');
const breakService = require('../services/breakService');
const websocketService = require('../services/websocketService');
const { asyncHandler } = require('../middleware/errorHandler');
const { resolveHospitalId } = require('../middleware/tenant');

const broadcastQueue = async (doctorId, date) => {
  try {
    await websocketService.broadcastQueueUpdate(doctorId, formatDatePart(date));
  } catch (err) {
    console.error('WebSocket broadcast error:', err.message);
  }
};

// Appointments with these statuses occupy a doctor time slot (not bookable by others)
const SLOT_BLOCKING_STATUSES = "('scheduled', 'confirmed', 'waiting', 'in_progress', 'rescheduled')";

function normalizeAppointmentTime(time) {
  return `${normalizeTimeValue(time)}:00`;
}

function appointmentTimeToMinutes(time) {
  const normalized = normalizeAppointmentTime(time);
  const [h, m] = normalized.split(':').map(Number);
  return h * 60 + m;
}

function appointmentIntervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

async function getReceptionistDoctorId(userId) {
  const r = await query('SELECT doctor_id FROM receptionists WHERE user_id = $1', [userId]);
  if (!r.rows.length || !r.rows[0].doctor_id) {
    throw Object.assign(new Error('Receptionist is not assigned to a doctor'), { status: 403 });
  }
  return r.rows[0].doctor_id;
}

async function doctorHasActiveReceptionist(doctorId) {
  const r = await query(
    `SELECT 1 FROM receptionists r
     JOIN users u ON u.id = r.user_id
     WHERE r.doctor_id = $1 AND u.is_active = true
     LIMIT 1`,
    [doctorId]
  );
  return r.rows.length > 0;
}

async function assertDoctorCanCollectPayment(req) {
  if (req.user.role !== 'doctor') return;
  const hasReceptionist = await doctorHasActiveReceptionist(req.user.doctor_id);
  if (hasReceptionist) {
    throw Object.assign(
      new Error('Payment collection is handled by your receptionist'),
      { status: 403 }
    );
  }
}

async function fetchPatientProfile(patientId, hospitalId = null) {
  const params = [patientId];
  let where = 'WHERE p.id = $1';
  if (hospitalId) {
    params.push(hospitalId);
    where += ` AND p.hospital_id = $${params.length}`;
  }
  const result = await query(
    `SELECT p.id, p.first_name, p.last_name, p.age, p.gender, p.phone, p.address,
            p.blood_group, p.medical_history, p.allergies, p.emergency_contact,
            p.visit_count, p.loyalty_tier, p.created_at, u.email
     FROM patients p
     LEFT JOIN users u ON u.id = p.user_id
     ${where}`,
    params
  );
  return result.rows[0] || null;
}

async function fetchMedicalHistory(patientId, limit = 10) {
  const visits = await query(
    `SELECT v.id, v.visit_date, v.diagnosis, v.symptoms, v.medical_notes, v.follow_up_date,
            v.created_at, d.first_name as doctor_first, d.last_name as doctor_last
     FROM visits v
     JOIN doctors d ON d.id = v.doctor_id
     WHERE v.patient_id = $1
     ORDER BY v.visit_date DESC, v.created_at DESC
     LIMIT $2`,
    [patientId, limit]
  );

  const prescriptions = await query(
    `SELECT pr.id, pr.created_at, pr.instructions,
            d.first_name as doctor_first, d.last_name as doctor_last
     FROM prescriptions pr
     JOIN doctors d ON d.id = pr.doctor_id
     WHERE pr.patient_id = $1
     ORDER BY pr.created_at DESC
     LIMIT $2`,
    [patientId, limit]
  );

  const history = [];
  for (const v of visits.rows) {
    history.push({
      type: 'visit',
      id: v.id,
      date: v.visit_date || v.created_at,
      doctor: `Dr. ${v.doctor_first} ${v.doctor_last}`,
      diagnosis: v.diagnosis,
      symptoms: v.symptoms,
      notes: v.medical_notes,
      followUp: v.follow_up_date,
    });
  }
  for (const pr of prescriptions.rows) {
    const meds = await query(
      `SELECT medicine_name, dosage, morning, afternoon, night, days, special_instructions
       FROM prescription_medicines WHERE prescription_id = $1`,
      [pr.id]
    );
    history.push({
      type: 'prescription',
      id: pr.id,
      date: pr.created_at,
      doctor: `Dr. ${pr.doctor_first} ${pr.doctor_last}`,
      instructions: pr.instructions,
      medicines: meds.rows,
    });
  }

  history.sort((a, b) => new Date(b.date) - new Date(a.date));
  return history.slice(0, limit);
}

async function fetchOngoingAppointment(doctorId, sessionDate) {
  const datePart = formatDatePart(sessionDate);
  const result = await query(
    `SELECT a.id, a.patient_id, a.queue_number, a.appointment_time, a.status, a.type,
            a.notes, a.actual_start_time, a.appointment_date
     FROM appointments a
     WHERE a.doctor_id = $1 AND a.appointment_date = $2 AND a.status = 'in_progress'
     ORDER BY a.actual_start_time DESC
     LIMIT 1`,
    [doctorId, datePart]
  );
  return result.rows[0] || null;
}

async function findNextAvailableTime(doctorId, datePart) {
  const now = new Date();
  let h = now.getHours();
  let m = now.getMinutes();

  for (let attempt = 0; attempt < 120; attempt += 1) {
    const timePart = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
    const conflict = await query(
      `SELECT 1 FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2 AND appointment_time = $3::time
         AND status IN ${SLOT_BLOCKING_STATUSES}`,
      [doctorId, datePart, timePart]
    );
    if (conflict.rows.length === 0) return timePart;
    m += 1;
    if (m >= 60) {
      m = 0;
      h += 1;
    }
    if (h >= 24) break;
  }

  throw Object.assign(new Error('Could not register emergency walk-in — try again in a moment'), { status: 409 });
}

async function ensureInvoiceForAppointment(appointmentId, hospitalId) {
  const existing = await query('SELECT * FROM invoices WHERE appointment_id = $1', [appointmentId]);
  if (existing.rows.length > 0) return existing.rows[0];

  const appt = await query(
    `SELECT a.*, d.consultation_fee FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id WHERE a.id = $1 AND a.hospital_id = $2`,
    [appointmentId, hospitalId]
  );
  if (appt.rows.length === 0) return null;

  const row = appt.rows[0];
  try {
    return await BillingService.createInvoice({
      hospitalId,
      appointmentId: row.id,
      patientId: row.patient_id,
      doctorId: row.doctor_id,
      subtotal: parseFloat(row.consultation_fee) || 500,
    });
  } catch (err) {
    if (err.code === '23505') {
      const retry = await query('SELECT * FROM invoices WHERE appointment_id = $1', [appointmentId]);
      return retry.rows[0] || null;
    }
    throw err;
  }
}

const addMinutesToTime = (date, time, minutes) => {
  const d = new Date(`${date}T${time}`);
  d.setMinutes(d.getMinutes() + minutes);
  return d;
};

exports.getDoctors = asyncHandler(async (req, res) => {
  const { specialization, search, page = 1, limit = 12 } = req.query;
  const offset = (page - 1) * limit;
  const params = [];
  let where = 'WHERE d.is_available = true';

  const hospitalId = resolveHospitalId(req);
  if (hospitalId) {
    params.push(hospitalId);
    where += ` AND d.hospital_id = $${params.length}`;
  }

  if (specialization) {
    params.push(specialization);
    where += ` AND s.name ILIKE $${params.length}`;
  }
  if (search) {
    params.push(`%${search}%`);
    where += ` AND (d.first_name ILIKE $${params.length} OR d.last_name ILIKE $${params.length} OR s.name ILIKE $${params.length})`;
  }

  let isFavoriteSelect = 'false AS is_favorite';
  if (req.user?.patient_id) {
    if (req.query.favorites === 'true') {
      params.push(req.user.patient_id);
      where += ` AND EXISTS(SELECT 1 FROM favorite_doctors fd WHERE fd.patient_id = $${params.length} AND fd.doctor_id = d.id)`;
    }
  } else if (req.query.favorites === 'true') {
    return res.json({
      success: true,
      data: [],
      pagination: { page: parseInt(page, 10), limit: parseInt(limit, 10), total: 0, totalPages: 0 },
    });
  }

  const countResult = await query(
    `SELECT COUNT(*) FROM doctors d
     LEFT JOIN specializations s ON s.id = d.specialization_id ${where}`,
    params
  );

  if (req.user?.patient_id) {
    params.push(req.user.patient_id);
    isFavoriteSelect = `EXISTS(SELECT 1 FROM favorite_doctors fd WHERE fd.patient_id = $${params.length} AND fd.doctor_id = d.id) AS is_favorite`;
  }

  params.push(limit, offset);
  const result = await query(
    `SELECT d.id, d.first_name, d.last_name, d.rating, d.total_reviews, d.consultation_fee,
            d.experience_years, d.avatar_url, d.slot_duration, d.avg_consultation_minutes,
            d.bio, d.qualification,
            s.name as specialization, s.icon as specialization_icon, dept.name as department,
            ${isFavoriteSelect}
     FROM doctors d
     LEFT JOIN specializations s ON s.id = d.specialization_id
     LEFT JOIN departments dept ON dept.id = d.department_id
     ${where}
     ORDER BY d.rating DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total: parseInt(countResult.rows[0].count, 10),
      totalPages: Math.ceil(parseInt(countResult.rows[0].count, 10) / limit),
    },
  });
});

exports.getDoctorById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const hospitalId = resolveHospitalId(req);
  const params = [id];
  let where = 'WHERE d.id = $1';
  if (hospitalId) {
    params.push(hospitalId);
    where += ` AND d.hospital_id = $${params.length}`;
  }

  const result = await query(
    `SELECT d.*, s.name as specialization, dept.name as department
     FROM doctors d
     LEFT JOIN specializations s ON s.id = d.specialization_id
     LEFT JOIN departments dept ON dept.id = d.department_id
     ${where}`,
    params
  );
  if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Doctor not found' });

  const schedule = await query('SELECT * FROM doctor_schedules WHERE doctor_id = $1 ORDER BY day_of_week', [id]);
  const reviews = await query(
    `SELECT r.*, p.first_name, p.last_name FROM reviews r
     JOIN patients p ON p.id = r.patient_id WHERE r.doctor_id = $1 ORDER BY r.created_at DESC LIMIT 10`,
    [id]
  );

  let isFavorite = false;
  if (req.user?.patient_id) {
    const fav = await query(
      'SELECT 1 FROM favorite_doctors WHERE patient_id = $1 AND doctor_id = $2',
      [req.user.patient_id, id]
    );
    isFavorite = fav.rows.length > 0;
  }

  res.json({ success: true, data: { ...result.rows[0], schedule: schedule.rows, reviews: reviews.rows, is_favorite: isFavorite } });
});

exports.getAvailableSlots = asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { date } = req.query;
  if (!date) return res.status(400).json({ success: false, message: 'Date is required' });

  if (isPastDate(date)) {
    return res.json({ success: true, data: [] });
  }

  const datePart = formatDatePart(date);
  const dayOfWeek = new Date(datePart + 'T12:00:00').getDay();
  const hospitalId = resolveHospitalId(req);
  const doctorParams = [doctorId];
  let doctorWhere = 'WHERE id = $1';
  if (hospitalId) {
    doctorParams.push(hospitalId);
    doctorWhere += ` AND hospital_id = $${doctorParams.length}`;
  }
  const doctor = await query(`SELECT slot_duration FROM doctors ${doctorWhere}`, doctorParams);
  if (doctor.rows.length === 0) return res.status(404).json({ success: false, message: 'Doctor not found' });

  const schedule = await query(
    'SELECT * FROM doctor_schedules WHERE doctor_id = $1 AND day_of_week = $2 AND is_working = true',
    [doctorId, dayOfWeek]
  );
  if (schedule.rows.length === 0) {
    return res.json({ success: true, data: [] });
  }

  const sch = schedule.rows[0];
  const slotDuration = doctor.rows[0].slot_duration || 15;
  const breaks = await breakService.fetchBreaksForDate(doctorId, datePart);

  if (breakService.isDateFullyBlocked(datePart, sch, breaks)) {
    return res.json({ success: true, data: [], blocked: true, reason: 'Doctor unavailable — vacation or holiday' });
  }

  const booked = await query(
    `SELECT appointment_time FROM appointments
     WHERE doctor_id = $1 AND appointment_date = $2 AND status IN ${SLOT_BLOCKING_STATUSES}`,
    [doctorId, datePart]
  );
  const bookedTimes = new Set(booked.rows.map((r) => normalizeTimeValue(r.appointment_time)));

  const sessions = [];
  if (sch.morning_start && sch.morning_end) sessions.push([sch.morning_start, sch.lunch_start || sch.morning_end]);
  if (sch.evening_start && sch.evening_end) sessions.push([sch.lunch_end || sch.evening_start, sch.evening_end]);

  const slots = [];
  for (const [start, end] of sessions) {
    let current = start;
    while (current < end) {
      const timeStr = normalizeTimeValue(current);
      if (!isPastSlot(datePart, timeStr)) {
        const isBooked = bookedTimes.has(timeStr);
        const blockReason = breakService.getSlotBlockReason(datePart, timeStr, slotDuration, breaks);
        const unavailable = isBooked || !!blockReason;
        slots.push({
          time: timeStr,
          available: !unavailable,
          reason: isBooked ? 'booked' : blockReason,
        });
      }
      const [h, m] = timeStr.split(':').map(Number);
      const totalMin = h * 60 + m + slotDuration;
      const nh = Math.floor(totalMin / 60);
      const nm = totalMin % 60;
      current = `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}:00`;
      if (current >= end) break;
    }
  }

  res.json({ success: true, data: slots });
});

async function getActiveAppointmentWithDoctorOnDate(patientId, appointmentDate, doctorId, excludeId = null) {
  const datePart = formatDatePart(appointmentDate);
  const params = [patientId, datePart, doctorId];
  let sql = `SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.doctor_id,
                    d.first_name as doctor_first, d.last_name as doctor_last
             FROM appointments a
             JOIN doctors d ON d.id = a.doctor_id
             WHERE a.patient_id = $1
               AND a.appointment_date = $2
               AND a.doctor_id = $3
               AND a.status NOT IN ('cancelled', 'completed', 'no_show', 'skipped')`;
  if (excludeId) {
    params.push(excludeId);
    sql += ` AND a.id != $${params.length}`;
  }
  sql += ' LIMIT 1';
  const result = await query(sql, params);
  return result.rows[0] || null;
}

async function getPatientTimeConflictOnDate(patientId, appointmentDate, appointmentTime, slotDuration, excludeId = null) {
  const datePart = formatDatePart(appointmentDate);
  const timePart = normalizeAppointmentTime(appointmentTime);
  const newStart = appointmentTimeToMinutes(timePart);
  const newEnd = newStart + (slotDuration || 15);

  const params = [patientId, datePart];
  let sql = `SELECT a.id, a.appointment_time, a.end_time, a.doctor_id,
                    d.first_name as doctor_first, d.last_name as doctor_last,
                    d.slot_duration
             FROM appointments a
             JOIN doctors d ON d.id = a.doctor_id
             WHERE a.patient_id = $1
               AND a.appointment_date = $2
               AND a.status NOT IN ('cancelled', 'completed', 'no_show', 'skipped')`;
  if (excludeId) {
    params.push(excludeId);
    sql += ` AND a.id != $${params.length}`;
  }

  const result = await query(sql, params);
  for (const row of result.rows) {
    const existingStart = appointmentTimeToMinutes(row.appointment_time);
    const existingDuration = row.slot_duration || 15;
    const existingEnd = row.end_time
      ? appointmentTimeToMinutes(row.end_time)
      : existingStart + existingDuration;

    if (appointmentIntervalsOverlap(newStart, newEnd, existingStart, existingEnd)) {
      return row;
    }
  }
  return null;
}

function formatConflictTimeMessage(conflict) {
  const conflictTime = String(conflict.appointment_time).substring(0, 5);
  return `You already have an appointment with Dr. ${conflict.doctor_first} ${conflict.doctor_last} at ${conflictTime} on this date. Choose a different time.`;
}

exports.bookAppointment = asyncHandler(async (req, res) => {
  const { doctorId, appointmentDate, appointmentTime, type = 'online', notes } = req.body;
  const patientId = req.user.patient_id;
  const datePart = formatDatePart(appointmentDate);
  const timePart = normalizeAppointmentTime(appointmentTime);

  const doctor = await query('SELECT * FROM doctors WHERE id = $1', [doctorId]);
  if (doctor.rows.length === 0) return res.status(404).json({ success: false, message: 'Doctor not found' });
  if (doctor.rows[0].hospital_id !== req.user.hospital_id) {
    return res.status(403).json({ success: false, message: 'Doctor is not available at your hospital' });
  }

  const existingAppt = await getActiveAppointmentWithDoctorOnDate(patientId, datePart, doctorId);
  if (existingAppt) {
    return res.status(409).json({
      success: false,
      message: 'You already have an appointment with this doctor on this date. Cancel it or choose another date.',
    });
  }

  const slotDuration = doctor.rows[0].slot_duration || 15;
  const timeConflict = await getPatientTimeConflictOnDate(patientId, datePart, timePart, slotDuration);
  if (timeConflict) {
    return res.status(409).json({
      success: false,
      message: formatConflictTimeMessage(timeConflict),
    });
  }

  if (isPastDate(datePart)) {
    return res.status(400).json({ success: false, message: 'Cannot book an appointment in the past' });
  }

  if (isPastSlot(datePart, timePart)) {
    return res.status(400).json({ success: false, message: 'Cannot book a time slot before the current time' });
  }

  const [h, m] = timePart.split(':').map(Number);
  const endMin = h * 60 + m + slotDuration;
  const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}:00`;

  const blockMsg = await breakService.checkSlotBlocked(doctorId, datePart, timePart, slotDuration);
  if (blockMsg) {
    return res.status(409).json({ success: false, message: blockMsg });
  }

  // Atomic insert — prevents two patients booking the same slot concurrently
  const appt = await query(
    `INSERT INTO appointments (hospital_id, patient_id, doctor_id, appointment_date, appointment_time, end_time, type, notes, booked_by, status)
     SELECT $1, $2, $3, $4::date, $5::time, $6::time, $7, $8, $9, 'scheduled'
     WHERE NOT EXISTS (
       SELECT 1 FROM appointments
       WHERE doctor_id = $3 AND appointment_date = $4::date AND appointment_time = $5::time
         AND status IN ${SLOT_BLOCKING_STATUSES}
     )
     RETURNING *`,
    [req.user.hospital_id, patientId, doctorId, datePart, timePart, endTime, type, notes, req.user.id]
  );

  if (appt.rows.length === 0) {
    return res.status(409).json({ success: false, message: 'Slot already booked. Please choose another time.' });
  }

  const queueInfo = await QueueService.assignQueueNumber(appt.rows[0].id, doctorId, datePart);

  const patientUser = await query('SELECT user_id FROM patients WHERE id = $1', [patientId]);
  await NotificationService.create({
    userId: patientUser.rows[0].user_id,
    type: 'appointment_confirmed',
    title: 'Appointment Confirmed',
    message: `Your appointment is confirmed. Queue #${queueInfo.queueNumber}`,
    metadata: { appointmentId: appt.rows[0].id, queueNumber: queueInfo.queueNumber },
  });

  await broadcastQueue(doctorId, datePart);

  res.status(201).json({ success: true, data: { ...appt.rows[0], ...queueInfo } });
});

const CANCELLATION_LIMIT_30_DAYS = 3;
const CANCELLATION_WINDOW_DAYS = 30;

async function getPatientCancellationStats(patientId) {
  const since = new Date();
  since.setDate(since.getDate() - CANCELLATION_WINDOW_DAYS);

  const result = await query(
    `SELECT COUNT(*) as count FROM appointments
     WHERE patient_id = $1 AND status = 'cancelled' AND updated_at >= $2`,
    [patientId, since.toISOString()]
  );

  const cancellationsLast30Days = parseInt(result.rows[0].count, 10);
  const remaining = Math.max(0, CANCELLATION_LIMIT_30_DAYS - cancellationsLast30Days);
  const warningLevel = cancellationsLast30Days >= 2 ? 'severe'
    : cancellationsLast30Days >= 1 ? 'moderate' : 'none';

  return {
    cancellationsLast30Days,
    maxAllowed: CANCELLATION_LIMIT_30_DAYS,
    remaining,
    canCancel: cancellationsLast30Days < CANCELLATION_LIMIT_30_DAYS,
    warningLevel,
  };
}

exports.getCancellationStats = asyncHandler(async (req, res) => {
  const stats = await getPatientCancellationStats(req.user.patient_id);
  res.json({ success: true, data: stats });
});

exports.getActiveAnnouncements = asyncHandler(async (req, res) => {
  const role = req.user.role === 'admin' ? 'hospital_admin' : req.user.role;
  const result = await query(
    `SELECT id, title, content, target_roles, created_at
     FROM announcements
     WHERE hospital_id = $1 AND is_active = true
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
       AND $2 = ANY(target_roles)
     ORDER BY created_at DESC
     LIMIT 10`,
    [req.user.hospital_id, role]
  );
  res.json({ success: true, data: result.rows });
});

exports.getFavoriteDoctors = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT d.id, d.first_name, d.last_name, d.rating, d.total_reviews, d.consultation_fee,
            d.experience_years, d.bio, d.qualification, s.name as specialization, true as is_favorite
     FROM favorite_doctors fd
     JOIN doctors d ON d.id = fd.doctor_id
     LEFT JOIN specializations s ON s.id = d.specialization_id
     WHERE fd.patient_id = $1 AND d.hospital_id = $2 AND d.is_available = true
     ORDER BY fd.created_at DESC`,
    [req.user.patient_id, req.user.hospital_id]
  );
  res.json({ success: true, data: result.rows });
});

exports.addFavoriteDoctor = asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const doctor = await query(
    'SELECT id FROM doctors WHERE id = $1 AND hospital_id = $2 AND is_available = true',
    [doctorId, req.user.hospital_id]
  );
  if (doctor.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Doctor not found' });
  }
  await query(
    `INSERT INTO favorite_doctors (patient_id, doctor_id) VALUES ($1, $2)
     ON CONFLICT (patient_id, doctor_id) DO NOTHING`,
    [req.user.patient_id, doctorId]
  );
  res.status(201).json({ success: true, message: 'Doctor added to favorites' });
});

exports.removeFavoriteDoctor = asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  await query(
    'DELETE FROM favorite_doctors WHERE patient_id = $1 AND doctor_id = $2',
    [req.user.patient_id, doctorId]
  );
  res.json({ success: true, message: 'Doctor removed from favorites' });
});

exports.getRecentCompletion = asyncHandler(async (req, res) => {
  const today = getLocalDateStr();
  const result = await query(
    `SELECT a.id, a.appointment_date, a.appointment_time, a.updated_at, a.doctor_id,
            d.first_name as doctor_first, d.last_name as doctor_last,
            (rv.id IS NOT NULL) as has_review
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     LEFT JOIN reviews rv ON rv.appointment_id = a.id AND rv.patient_id = a.patient_id
     WHERE a.patient_id = $1 AND a.appointment_date = $2 AND a.status = 'completed'
     ORDER BY a.updated_at DESC
     LIMIT 1`,
    [req.user.patient_id, today]
  );
  res.json({ success: true, data: result.rows[0] || null });
});

exports.getMyAppointments = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;
  const offset = (page - 1) * limit;
  const params = [req.user.patient_id];
  let where = 'WHERE a.patient_id = $1';

  if (status === 'upcoming') {
    where += ` AND a.appointment_date >= CURRENT_DATE AND a.status NOT IN ('cancelled', 'completed', 'no_show', 'skipped')`;
  } else if (status === 'past') {
    where += ` AND (a.appointment_date < CURRENT_DATE OR a.status IN ('completed', 'cancelled', 'no_show', 'skipped'))`;
  }

  params.push(limit, offset);
  const result = await query(
    `SELECT a.*, d.first_name as doctor_first, d.last_name as doctor_last, s.name as specialization,
            (rv.id IS NOT NULL) as has_review
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     LEFT JOIN specializations s ON s.id = d.specialization_id
     LEFT JOIN reviews rv ON rv.appointment_id = a.id AND rv.patient_id = a.patient_id
     ${where}
     ORDER BY a.appointment_date DESC, a.appointment_time DESC
     LIMIT $2 OFFSET $3`,
    params
  );

  const rows = result.rows.map((row) => ({
    ...row,
    appointment_date: formatDatePart(row.appointment_date),
    status: row.status === 'scheduled' && row.queue_number != null ? 'confirmed' : row.status,
  }));

  res.json({ success: true, data: rows });
});

exports.cancelAppointment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason, confirmed } = req.body;

  const appt = await query(
    `SELECT * FROM appointments WHERE id = $1 AND patient_id = $2`,
    [id, req.user.patient_id]
  );
  if (appt.rows.length === 0) return res.status(404).json({ success: false, message: 'Appointment not found' });
  if (['completed', 'cancelled'].includes(appt.rows[0].status)) {
    return res.status(400).json({ success: false, message: 'Cannot cancel this appointment' });
  }
  if (appt.rows[0].status === 'in_progress') {
    return res.status(400).json({ success: false, message: 'Cannot cancel while your consultation is in progress' });
  }

  const stats = await getPatientCancellationStats(req.user.patient_id);
  if (!stats.canCancel) {
    return res.status(429).json({
      success: false,
      message: `Cancellation limit reached (${CANCELLATION_LIMIT_30_DAYS} per ${CANCELLATION_WINDOW_DAYS} days). Please contact reception for help.`,
      code: 'CANCELLATION_LIMIT',
      data: stats,
    });
  }

  const trimmedReason = (reason || '').trim();
  if (trimmedReason.length < 10) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a reason for cancellation (at least 10 characters)',
    });
  }

  if (stats.warningLevel === 'severe' && !confirmed) {
    return res.status(400).json({
      success: false,
      message: 'Please confirm that you understand the cancellation policy',
      code: 'CONFIRMATION_REQUIRED',
      data: stats,
    });
  }

  await query(
    `UPDATE appointments
     SET status = 'cancelled', cancellation_reason = $1, queue_number = NULL, estimated_time = NULL, updated_at = NOW()
     WHERE id = $2`,
    [trimmedReason, id]
  );
  await QueueService.reorderQueueBySlot(appt.rows[0].doctor_id, appt.rows[0].appointment_date);
  await broadcastQueue(appt.rows[0].doctor_id, appt.rows[0].appointment_date);

  const updatedStats = await getPatientCancellationStats(req.user.patient_id);
  res.json({
    success: true,
    message: 'Appointment cancelled',
    data: { cancellationStats: updatedStats },
  });
});

exports.rescheduleAppointment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { appointmentDate, appointmentTime } = req.body;

  const datePart = formatDatePart(appointmentDate);
  const timePart = normalizeAppointmentTime(appointmentTime);

  const appt = await query(
    `SELECT * FROM appointments WHERE id = $1 AND patient_id = $2`,
    [id, req.user.patient_id]
  );
  if (appt.rows.length === 0) return res.status(404).json({ success: false, message: 'Appointment not found' });

  if (isPastDate(datePart)) {
    return res.status(400).json({ success: false, message: 'Cannot reschedule to a past date' });
  }

  if (isPastSlot(datePart, timePart)) {
    return res.status(400).json({ success: false, message: 'Cannot reschedule to a time before the current time' });
  }

  const doctorId = appt.rows[0].doctor_id;
  const doctorRow = await query('SELECT slot_duration FROM doctors WHERE id = $1', [doctorId]);
  const slotDuration = doctorRow.rows[0]?.slot_duration || 15;

  const conflict = await getActiveAppointmentWithDoctorOnDate(req.user.patient_id, datePart, doctorId, id);
  if (conflict) {
    return res.status(409).json({
      success: false,
      message: 'You already have another appointment with this doctor on this date. Cancel it or choose another date.',
    });
  }

  const timeConflict = await getPatientTimeConflictOnDate(
    req.user.patient_id,
    datePart,
    timePart,
    slotDuration,
    id,
  );
  if (timeConflict) {
    return res.status(409).json({
      success: false,
      message: formatConflictTimeMessage(timeConflict),
    });
  }

  const oldDatePart = formatDatePart(appt.rows[0].appointment_date);
  const blockMsg = await breakService.checkSlotBlocked(doctorId, datePart, timePart, slotDuration);
  if (blockMsg) {
    return res.status(409).json({ success: false, message: blockMsg });
  }

  const [h, m] = timePart.split(':').map(Number);
  const endMin = h * 60 + m + slotDuration;
  const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}:00`;

  const updated = await query(
    `UPDATE appointments SET appointment_date = $1::date, appointment_time = $2::time, end_time = $4::time,
            status = 'rescheduled', updated_at = NOW()
     WHERE id = $3
       AND NOT EXISTS (
         SELECT 1 FROM appointments other
         WHERE other.doctor_id = (SELECT doctor_id FROM appointments WHERE id = $3)
           AND other.appointment_date = $1::date AND other.appointment_time = $2::time
           AND other.id != $3
           AND other.status IN ${SLOT_BLOCKING_STATUSES}
       )
     RETURNING *`,
    [datePart, timePart, id, endTime]
  );

  if (updated.rows.length === 0) {
    return res.status(409).json({ success: false, message: 'Slot already booked. Please choose another time.' });
  }

  const queueInfo = await QueueService.assignQueueNumber(id, doctorId, datePart);
  if (oldDatePart !== datePart) {
    await QueueService.reorderQueueBySlot(doctorId, oldDatePart);
    await broadcastQueue(doctorId, oldDatePart);
  }
  await broadcastQueue(doctorId, datePart);

  const fresh = await query('SELECT * FROM appointments WHERE id = $1', [id]);
  res.json({ success: true, data: { ...fresh.rows[0], ...queueInfo } });
});

exports.getLiveQueue = asyncHandler(async (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const status = await QueueService.getPatientQueueStatus(req.user.patient_id, date);
  res.json({ success: true, data: status });
});

exports.getDoctorDashboard = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctor_id;
  const today = getLocalDateStr();

  const stats = await query(
    `SELECT
      SUM(CASE WHEN appointment_date = $2 THEN 1 ELSE 0 END)::int as today_patients,
      SUM(CASE WHEN appointment_date = $2 AND status = 'completed' THEN 1 ELSE 0 END)::int as completed,
      SUM(CASE WHEN appointment_date = $2 AND status IN ('confirmed','waiting','scheduled','in_progress') THEN 1 ELSE 0 END)::int as pending,
      SUM(CASE WHEN appointment_date = $2 AND status = 'cancelled' THEN 1 ELSE 0 END)::int as cancelled,
      COUNT(DISTINCT CASE WHEN appointment_date = $2 THEN patient_id END)::int as unique_patients
     FROM appointments WHERE doctor_id = $1`,
    [doctorId, today]
  );

  const revenue = await query(
    `SELECT COALESCE(SUM(CASE WHEN created_at::date = $2 THEN total_amount ELSE 0 END), 0) as today_revenue
     FROM invoices WHERE doctor_id = $1 AND status = 'paid'`,
    [doctorId, today]
  );

  const totalRevenue = await query(
    `SELECT COALESCE(SUM(total_amount), 0) as total FROM invoices WHERE doctor_id = $1 AND status = 'paid'`,
    [doctorId]
  );

  const queue = await QueueService.getDoctorQueue(doctorId, today);
  const hasActiveReceptionist = await doctorHasActiveReceptionist(doctorId);

  res.json({
    success: true,
    data: {
      stats: {
        today_patients: Number(stats.rows[0].today_patients) || 0,
        completed: Number(stats.rows[0].completed) || 0,
        pending: Number(stats.rows[0].pending) || 0,
        cancelled: Number(stats.rows[0].cancelled) || 0,
        unique_patients: Number(stats.rows[0].unique_patients) || 0,
        today_revenue: Number(revenue.rows[0].today_revenue) || 0,
        total_revenue: Number(totalRevenue.rows[0].total) || 0,
        waiting: queue.queue.filter((q) => ['confirmed', 'waiting', 'scheduled'].includes(q.status)).length,
      },
      queue,
      hasActiveReceptionist,
    },
  });
});

exports.getDoctorAnalytics = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctor_id;
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 7), 365);
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceStr = since.toISOString().split('T')[0];

  const [consultStats, waitStats, doctorRow, repeatStats, apptStats, revenue, reviewStats, weekly, completedCount] = await Promise.all([
    query(
      `SELECT AVG(COALESCE(consultation_minutes,
        EXTRACT(EPOCH FROM (actual_end_time - actual_start_time)) / 60))::numeric(10,1) as avg_consultation
       FROM appointments
       WHERE doctor_id = $1 AND status = 'completed' AND appointment_date >= $2
         AND (consultation_minutes IS NOT NULL OR (actual_start_time IS NOT NULL AND actual_end_time IS NOT NULL))`,
      [doctorId, sinceStr]
    ),
    query(
      `SELECT AVG(GREATEST(0, EXTRACT(EPOCH FROM (
         actual_start_time - (appointment_date + appointment_time)
       )) / 60))::numeric(10,1) as avg_wait
       FROM appointments
       WHERE doctor_id = $1 AND status = 'completed' AND appointment_date >= $2 AND actual_start_time IS NOT NULL`,
      [doctorId, sinceStr]
    ),
    query('SELECT rating, total_reviews, avg_consultation_minutes FROM doctors WHERE id = $1', [doctorId]),
    query(
      `SELECT
         COUNT(*)::int as total_patients,
         COUNT(*) FILTER (WHERE cnt > 1)::int as repeat_patients
       FROM (
         SELECT patient_id, COUNT(*) as cnt FROM appointments
         WHERE doctor_id = $1 AND status = 'completed' AND appointment_date >= $2
         GROUP BY patient_id
       ) sub`,
      [doctorId, sinceStr]
    ),
    query(
      `SELECT COUNT(*)::int as total,
              COUNT(*) FILTER (WHERE status IN ('no_show', 'skipped'))::int as no_shows
       FROM appointments WHERE doctor_id = $1 AND appointment_date >= $2`,
      [doctorId, sinceStr]
    ),
    query(
      `SELECT COALESCE(SUM(total_amount), 0)::numeric(12,2) as revenue
       FROM invoices WHERE doctor_id = $1 AND status = 'paid'
         AND created_at >= NOW() - ($2 || ' days')::interval`,
      [doctorId, String(days)]
    ),
    query(
      `SELECT AVG(rating)::numeric(3,2) as avg_rating, COUNT(*)::int as review_count
       FROM reviews WHERE doctor_id = $1`,
      [doctorId]
    ),
    query(
      `SELECT appointment_date as date,
              COUNT(*) FILTER (WHERE status = 'completed')::int as completed,
              COUNT(*) FILTER (WHERE status IN ('cancelled'))::int as cancelled,
              COUNT(*)::int as total
       FROM appointments
       WHERE doctor_id = $1 AND appointment_date >= CURRENT_DATE - INTERVAL '6 days'
       GROUP BY appointment_date ORDER BY appointment_date`,
      [doctorId]
    ),
    query(
      `SELECT COUNT(*)::int as count FROM appointments
       WHERE doctor_id = $1 AND status = 'completed' AND appointment_date >= $2`,
      [doctorId, sinceStr]
    ),
  ]);

  const totalPatients = repeatStats.rows[0].total_patients || 0;
  const repeatPatients = repeatStats.rows[0].repeat_patients || 0;
  const totalAppts = apptStats.rows[0].total || 0;
  const noShows = apptStats.rows[0].no_shows || 0;
  const doc = doctorRow.rows[0] || {};

  res.json({
    success: true,
    data: {
      periodDays: days,
      stats: {
        avgConsultationMinutes: Number(consultStats.rows[0].avg_consultation) || Number(doc.avg_consultation_minutes) || 0,
        avgWaitMinutes: Number(waitStats.rows[0].avg_wait) || 0,
        patientSatisfaction: Number(reviewStats.rows[0].avg_rating) || Number(doc.rating) || 0,
        totalReviews: Number(reviewStats.rows[0].review_count) || Number(doc.total_reviews) || 0,
        repeatPatientPercent: totalPatients > 0 ? Math.round((repeatPatients / totalPatients) * 100) : 0,
        noShowRate: totalAppts > 0 ? Math.round((noShows / totalAppts) * 100) : 0,
        monthlyRevenue: Number(revenue.rows[0].revenue) || 0,
        completedConsultations: completedCount.rows[0].count || 0,
        totalAppointments: totalAppts,
      },
      charts: { dailyAppointments: weekly.rows },
    },
  });
});

exports.getDoctorQueue = asyncHandler(async (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const data = await QueueService.getDoctorQueue(req.user.doctor_id, date);
  res.json({ success: true, data });
});

exports.callNextPatient = asyncHandler(async (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const result = await QueueService.callNext(req.user.doctor_id, date);
  await websocketService.sendQueueTurnAlerts(req.user.doctor_id, date, result.currentServing);
  await broadcastQueue(req.user.doctor_id, date);
  res.json({ success: true, data: result });
});

exports.completePatient = asyncHandler(async (req, res) => {
  const { appointmentId } = req.body;

  const appt = await query(
    `SELECT doctor_id, appointment_date FROM appointments WHERE id = $1 AND doctor_id = $2`,
    [appointmentId, req.user.doctor_id]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }

  const date = formatDatePart(appt.rows[0].appointment_date);
  const result = await QueueService.completePatient(req.user.doctor_id, date, appointmentId);
  await ensureInvoiceForAppointment(appointmentId, req.user.hospital_id);
  await NotificationService.notifyQueueUpdate(req.user.doctor_id, date);
  await broadcastQueue(req.user.doctor_id, date);
  res.json({ success: true, data: result });
});

exports.skipPatient = asyncHandler(async (req, res) => {
  const { appointmentId } = req.body;

  const appt = await query(
    `SELECT doctor_id, appointment_date, patient_id FROM appointments WHERE id = $1 AND doctor_id = $2`,
    [appointmentId, req.user.doctor_id]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }

  await query(`UPDATE appointments SET status = 'skipped', queue_number = NULL, estimated_time = NULL, updated_at = NOW() WHERE id = $1`, [appointmentId]);

  const date = formatDatePart(appt.rows[0].appointment_date);
  await QueueService.reorderQueueBySlot(appt.rows[0].doctor_id, date);
  await broadcastQueue(appt.rows[0].doctor_id, date);

  res.json({ success: true, message: 'Patient skipped' });
});

exports.pauseQueue = asyncHandler(async (req, res) => {
  const date = req.query.date || getLocalDateStr();
  const { reason } = req.body;
  await query(
    `UPDATE queue_sessions SET is_paused = true, pause_reason = $1, updated_at = NOW()
     WHERE doctor_id = $2 AND session_date = $3`,
    [reason, req.user.doctor_id, date]
  );
  await broadcastQueue(req.user.doctor_id, date);
  res.json({ success: true, message: 'Queue paused' });
});

exports.resumeQueue = asyncHandler(async (req, res) => {
  const date = req.query.date || getLocalDateStr();
  await query(
    `UPDATE queue_sessions SET is_paused = false, pause_reason = NULL, updated_at = NOW()
     WHERE doctor_id = $1 AND session_date = $2`,
    [req.user.doctor_id, date]
  );
  await broadcastQueue(req.user.doctor_id, date);
  res.json({ success: true, message: 'Queue resumed' });
});

exports.getDoctorSchedule = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT day_of_week, is_working, morning_start, morning_end, lunch_start, lunch_end,
            evening_start, evening_end, tea_break_start, tea_break_end
     FROM doctor_schedules WHERE doctor_id = $1 ORDER BY day_of_week`,
    [req.user.doctor_id]
  );
  res.json({ success: true, data: result.rows });
});

exports.updateSchedule = asyncHandler(async (req, res) => {
  const { schedules } = req.body;
  for (const sch of schedules) {
    await query(
      `INSERT INTO doctor_schedules (doctor_id, day_of_week, is_working, morning_start, morning_end,
        lunch_start, lunch_end, evening_start, evening_end, tea_break_start, tea_break_end)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (doctor_id, day_of_week) DO UPDATE SET
         is_working = EXCLUDED.is_working, morning_start = EXCLUDED.morning_start,
         morning_end = EXCLUDED.morning_end, lunch_start = EXCLUDED.lunch_start,
         lunch_end = EXCLUDED.lunch_end, evening_start = EXCLUDED.evening_start,
         evening_end = EXCLUDED.evening_end`,
      [req.user.doctor_id, sch.dayOfWeek, sch.isWorking, sch.morningStart, sch.morningEnd,
        sch.lunchStart, sch.lunchEnd, sch.eveningStart, sch.eveningEnd, sch.teaBreakStart, sch.teaBreakEnd]
    );
  }
  res.json({ success: true, message: 'Schedule updated' });
});

exports.getDoctorBreaks = asyncHandler(async (req, res) => {
  const from = req.query.from || getLocalDateStr();
  const to = req.query.to || from;
  const breaks = await breakService.fetchBreaksForDoctor(req.user.doctor_id, from, to);
  res.json({ success: true, data: breaks });
});

exports.createDoctorBreak = asyncHandler(async (req, res) => {
  const allowed = ['lunch', 'tea', 'emergency', 'vacation', 'holiday'];
  const parsed = breakService.buildBreakDatetimes(req.body);
  if (!allowed.includes(parsed.breakType)) {
    return res.status(400).json({ success: false, message: 'Invalid break type' });
  }
  if (Number.isNaN(parsed.start.getTime()) || Number.isNaN(parsed.end.getTime())) {
    return res.status(400).json({ success: false, message: 'Invalid break dates' });
  }
  if (parsed.end <= parsed.start) {
    return res.status(400).json({ success: false, message: 'End must be after start' });
  }

  const result = await query(
    `INSERT INTO doctor_breaks (doctor_id, break_type, start_datetime, end_datetime, reason)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.user.doctor_id, parsed.breakType, parsed.start, parsed.end, req.body.reason || null]
  );
  res.status(201).json({ success: true, data: result.rows[0] });
});

exports.deleteDoctorBreak = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    'DELETE FROM doctor_breaks WHERE id = $1 AND doctor_id = $2 RETURNING id',
    [id, req.user.doctor_id]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Break not found' });
  }
  res.json({ success: true, message: 'Time off removed' });
});

exports.getPatientHistory = asyncHandler(async (req, res) => {
  const { patientId } = req.params;
  const linked = await query(
    'SELECT 1 FROM appointments WHERE patient_id = $1 AND doctor_id = $2 LIMIT 1',
    [patientId, req.user.doctor_id]
  );
  if (linked.rows.length === 0) {
    return res.status(403).json({ success: false, message: 'This patient is not linked to your appointments' });
  }
  const patient = await fetchPatientProfile(patientId, req.user.hospital_id);
  if (!patient) {
    return res.status(404).json({ success: false, message: 'Patient not found' });
  }
  const history = await fetchMedicalHistory(patientId, 10);
  res.json({ success: true, data: { patient, history } });
});

exports.getDoctorCurrentPatient = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctor_id;
  const sessionDate = req.query.date || getLocalDateStr();
  const appointment = await fetchOngoingAppointment(doctorId, sessionDate);

  if (!appointment) {
    return res.json({ success: true, data: null });
  }

  const patient = await fetchPatientProfile(appointment.patient_id, req.user.hospital_id);
  if (!patient) {
    return res.json({ success: true, data: null });
  }

  const history = await fetchMedicalHistory(appointment.patient_id, 10);
  const existingPres = await query(
    'SELECT id FROM prescriptions WHERE appointment_id = $1',
    [appointment.id]
  );

  res.json({
    success: true,
    data: {
      appointment: { ...appointment, hasPrescription: existingPres.rows.length > 0 },
      patient,
      history,
    },
  });
});

exports.getReceptionPatient = asyncHandler(async (req, res) => {
  const { patientId } = req.params;
  const patient = await fetchPatientProfile(patientId, req.user.hospital_id);
  if (!patient) {
    return res.status(404).json({ success: false, message: 'Patient not found' });
  }
  res.json({ success: true, data: { patient } });
});

exports.getReceptionCurrentPatient = asyncHandler(async (req, res) => {
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
  const sessionDate = req.query.date ? formatDatePart(req.query.date) : getLocalDateStr();
  const appointment = await fetchOngoingAppointment(doctorId, sessionDate);

  if (!appointment) {
    return res.json({ success: true, data: null });
  }

  const patient = await fetchPatientProfile(appointment.patient_id, req.user.hospital_id);
  if (!patient) {
    return res.json({ success: true, data: null });
  }

  res.json({ success: true, data: { appointment, patient } });
});

exports.createPrescription = asyncHandler(async (req, res) => {
  const { appointmentId, patientId, instructions, medicines = [] } = req.body;

  if (!appointmentId || !patientId) {
    return res.status(400).json({ success: false, message: 'Appointment and patient are required' });
  }

  const appt = await query(
    `SELECT a.*, p.user_id as patient_user_id
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     WHERE a.id = $1 AND a.doctor_id = $2`,
    [appointmentId, req.user.doctor_id]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }
  if (appt.rows[0].patient_id !== patientId) {
    return res.status(400).json({ success: false, message: 'Patient mismatch' });
  }

  const existing = await query('SELECT id FROM prescriptions WHERE appointment_id = $1', [appointmentId]);
  let isUpdate = existing.rows.length > 0;
  const status = appt.rows[0].status;
  const editableStatuses = ['in_progress', 'completed'];

  if (!editableStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Prescription can only be added or updated during or after a consultation',
    });
  }

  const validMeds = (medicines || []).filter((m) => m.name?.trim());
  if (!instructions?.trim() && validMeds.length === 0) {
    return res.status(400).json({ success: false, message: 'Add instructions or at least one medicine' });
  }

  let presId;

  if (isUpdate) {
    presId = existing.rows[0].id;
    await query('UPDATE prescriptions SET instructions = $1 WHERE id = $2', [instructions?.trim() || null, presId]);
    await query('DELETE FROM prescription_medicines WHERE prescription_id = $1', [presId]);
  } else {
    try {
      const pres = await query(
        `INSERT INTO prescriptions (appointment_id, patient_id, doctor_id, instructions)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [appointmentId, patientId, req.user.doctor_id, instructions?.trim() || null]
      );
      presId = pres.rows[0].id;
    } catch (err) {
      if (err.code !== '23505') throw err;
      const dup = await query('SELECT id FROM prescriptions WHERE appointment_id = $1', [appointmentId]);
      if (dup.rows.length === 0) throw err;
      isUpdate = true;
      presId = dup.rows[0].id;
      await query('UPDATE prescriptions SET instructions = $1 WHERE id = $2', [instructions?.trim() || null, presId]);
      await query('DELETE FROM prescription_medicines WHERE prescription_id = $1', [presId]);
    }
  }

  for (const med of validMeds) {
    await query(
      `INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, morning, afternoon, night, days, special_instructions)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        presId, med.name.trim(), med.dosage?.trim() || null,
        !!med.morning, !!med.afternoon, !!med.night,
        med.days || null, med.instructions?.trim() || null,
      ]
    );
  }

  let pdfUrl = null;
  try {
    const prescriptionPdfService = require('../services/prescriptionPdfService');
    const pdf = await prescriptionPdfService.generatePrescriptionPdf(presId);
    pdfUrl = pdf.pdfUrl;
  } catch (err) {
    console.error('PDF generation failed:', err.message);
  }

  if (appt.rows[0].patient_user_id) {
    await NotificationService.create({
      userId: appt.rows[0].patient_user_id,
      type: 'prescription',
      title: isUpdate ? 'Prescription Updated' : 'New Prescription Available',
      message: isUpdate
        ? 'Your doctor has updated your prescription. View the latest version in Prescriptions.'
        : 'Your doctor has issued a prescription. View it in the Prescriptions section.',
      metadata: { prescriptionId: presId, appointmentId },
    });
  }

  const updated = await query('SELECT * FROM prescriptions WHERE id = $1', [presId]);
  res.status(isUpdate ? 200 : 201).json({
    success: true,
    message: isUpdate ? 'Prescription updated' : 'Prescription created',
    data: { ...updated.rows[0], pdfUrl },
  });
});

exports.getAppointmentPrescription = asyncHandler(async (req, res) => {
  const { appointmentId } = req.params;
  const appt = await query(
    'SELECT id FROM appointments WHERE id = $1 AND doctor_id = $2',
    [appointmentId, req.user.doctor_id]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }

  const pres = await query('SELECT * FROM prescriptions WHERE appointment_id = $1', [appointmentId]);
  if (pres.rows.length === 0) {
    return res.json({ success: true, data: null });
  }

  const meds = await query(
    `SELECT medicine_name, dosage, morning, afternoon, night, days, special_instructions
     FROM prescription_medicines WHERE prescription_id = $1`,
    [pres.rows[0].id]
  );

  res.json({
    success: true,
    data: {
      ...pres.rows[0],
      medicines: meds.rows.map((m) => ({
        name: m.medicine_name,
        dosage: m.dosage,
        morning: m.morning,
        afternoon: m.afternoon,
        night: m.night,
        days: m.days,
        instructions: m.special_instructions,
      })),
    },
  });
});

exports.downloadPrescriptionPdf = asyncHandler(async (req, res) => {
  const prescriptionPdfService = require('../services/prescriptionPdfService');
  const { id } = req.params;

  const pres = await query(
    `SELECT p.*, pt.hospital_id as patient_hospital_id
     FROM prescriptions p
     JOIN patients pt ON pt.id = p.patient_id
     WHERE p.id = $1`,
    [id]
  );
  if (pres.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Prescription not found' });
  }

  const record = pres.rows[0];
  if (req.user.role === 'patient' && record.patient_id !== req.user.patient_id) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  if (req.user.role === 'doctor' && record.doctor_id !== req.user.doctor_id) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  if (req.user.role === 'receptionist') {
    const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
    if (record.doctor_id !== doctorId || record.patient_hospital_id !== req.user.hospital_id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
  }

  await prescriptionPdfService.generatePrescriptionPdf(id);
  const filepath = prescriptionPdfService.getPdfPath(id);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="prescription-${id}.pdf"`);
  fs.createReadStream(filepath).pipe(res);
});

async function fetchPrescriptionsWithMedicines(prescriptionRows) {
  const rows = [];
  for (const pr of prescriptionRows) {
    const meds = await query(
      `SELECT medicine_name as name, dosage, morning, afternoon, night, days, special_instructions as instructions
       FROM prescription_medicines WHERE prescription_id = $1`,
      [pr.id]
    );
    rows.push({ ...pr, medicines: meds.rows });
  }
  return rows;
}

exports.getPrescriptions = asyncHandler(async (req, res) => {
  let prescriptions;

  if (req.user.role === 'doctor') {
    prescriptions = await query(
      `SELECT p.*, d.first_name as doctor_first, d.last_name as doctor_last,
              pt.first_name as patient_first, pt.last_name as patient_last,
              a.appointment_date, a.appointment_time, a.status as appointment_status
       FROM prescriptions p
       JOIN doctors d ON d.id = p.doctor_id
       JOIN patients pt ON pt.id = p.patient_id
       LEFT JOIN appointments a ON a.id = p.appointment_id
       WHERE p.doctor_id = $1 AND d.hospital_id = $2
       ORDER BY p.created_at DESC`,
      [req.user.doctor_id, req.user.hospital_id]
    );
  } else {
    const patientId = req.user.patient_id;
    if (!patientId) {
      return res.status(400).json({ success: false, message: 'Patient profile not found' });
    }
    prescriptions = await query(
      `SELECT p.*, d.first_name as doctor_first, d.last_name as doctor_last,
              a.appointment_date, a.appointment_time
       FROM prescriptions p
       JOIN doctors d ON d.id = p.doctor_id
       LEFT JOIN appointments a ON a.id = p.appointment_id
       WHERE p.patient_id = $1
       ORDER BY p.created_at DESC`,
      [patientId]
    );
  }

  const rows = await fetchPrescriptionsWithMedicines(prescriptions.rows);
  res.json({ success: true, data: rows });
});

exports.updatePrescription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { instructions, medicines = [] } = req.body;

  const pres = await query(
    `SELECT p.*, a.status as appointment_status, a.patient_id, pt.user_id as patient_user_id
     FROM prescriptions p
     JOIN appointments a ON a.id = p.appointment_id
     JOIN patients pt ON pt.id = p.patient_id
     WHERE p.id = $1 AND p.doctor_id = $2`,
    [id, req.user.doctor_id]
  );
  if (pres.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Prescription not found' });
  }

  const record = pres.rows[0];
  if (!['in_progress', 'completed'].includes(record.appointment_status)) {
    return res.status(400).json({ success: false, message: 'This prescription cannot be updated' });
  }

  const validMeds = (medicines || []).filter((m) => m.name?.trim());
  if (!instructions?.trim() && validMeds.length === 0) {
    return res.status(400).json({ success: false, message: 'Add instructions or at least one medicine' });
  }

  await query('UPDATE prescriptions SET instructions = $1 WHERE id = $2', [instructions?.trim() || null, id]);
  await query('DELETE FROM prescription_medicines WHERE prescription_id = $1', [id]);

  for (const med of validMeds) {
    await query(
      `INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, morning, afternoon, night, days, special_instructions)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id, med.name.trim(), med.dosage?.trim() || null,
        !!med.morning, !!med.afternoon, !!med.night,
        med.days || null, med.instructions?.trim() || null,
      ]
    );
  }

  let pdfUrl = null;
  try {
    const prescriptionPdfService = require('../services/prescriptionPdfService');
    const pdf = await prescriptionPdfService.generatePrescriptionPdf(id);
    pdfUrl = pdf.pdfUrl;
  } catch (err) {
    console.error('PDF generation failed:', err.message);
  }

  if (record.patient_user_id) {
    await NotificationService.create({
      userId: record.patient_user_id,
      type: 'prescription',
      title: 'Prescription Updated',
      message: 'Your doctor has updated your prescription. View the latest version in Prescriptions.',
      metadata: { prescriptionId: id, appointmentId: record.appointment_id },
    });
  }

  const updated = await query('SELECT * FROM prescriptions WHERE id = $1', [id]);
  res.json({
    success: true,
    message: 'Prescription updated',
    data: { ...updated.rows[0], pdfUrl },
  });
});

exports.getInvoices = asyncHandler(async (req, res) => {
  const patientId = req.user.patient_id;
  if (!patientId) {
    return res.status(400).json({ success: false, message: 'Patient profile not found' });
  }
  const result = await query(
    `SELECT i.*, d.first_name as doctor_first, d.last_name as doctor_last
     FROM invoices i LEFT JOIN doctors d ON d.id = i.doctor_id
     WHERE i.patient_id = $1 ORDER BY i.created_at DESC`,
    [patientId]
  );
  res.json({ success: true, data: result.rows });
});

exports.collectPayment = asyncHandler(async (req, res) => {
  const { invoiceId, amount, paymentMethod, transactionId, notes } = req.body;

  await assertDoctorCanCollectPayment(req);

  const inv = await query('SELECT * FROM invoices WHERE id = $1', [invoiceId]);
  if (inv.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Invoice not found' });
  }

  await assertCanCollectInvoice(req, inv.rows[0]);

  const payAmount = parseFloat(amount);
  if (Number.isFinite(payAmount) && payAmount > 0) {
    await BillingService.setCustomInvoiceAmount(invoiceId, payAmount);
  }

  const result = await BillingService.collectPayment({
    invoiceId, amount, paymentMethod, collectedBy: req.user.id, transactionId, notes,
  });
  res.json({ success: true, data: result, message: 'Payment collected' });
});

async function assertCanCollectInvoice(req, inv) {
  if (inv.hospital_id !== req.user.hospital_id) {
    throw Object.assign(new Error('Invoice not found'), { status: 403 });
  }
  if (req.user.role === 'receptionist') {
    const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
    if (inv.doctor_id !== doctorId) {
      throw Object.assign(new Error('You can only collect payments for your assigned doctor'), { status: 403 });
    }
  }
  if (req.user.role === 'doctor' && inv.doctor_id !== req.user.doctor_id) {
    throw Object.assign(new Error('You can only collect payments for your own patients'), { status: 403 });
  }
}

async function resolveCollectorDoctorId(req) {
  if (req.user.role === 'doctor') return req.user.doctor_id;
  return req.user.assigned_doctor_id || getReceptionistDoctorId(req.user.id);
}

exports.collectPatientPayment = asyncHandler(async (req, res) => {
  const { patientId, appointmentId, amount, paymentMethod, transactionId, notes } = req.body;

  await assertDoctorCanCollectPayment(req);

  if (!patientId) {
    return res.status(400).json({ success: false, message: 'Patient is required' });
  }

  const patient = await query(
    'SELECT id FROM patients WHERE id = $1 AND hospital_id = $2',
    [patientId, req.user.hospital_id]
  );
  if (patient.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Patient not found' });
  }

  const doctorId = await resolveCollectorDoctorId(req);
  const payAmount = parseFloat(amount);

  let invoice = null;

  if (appointmentId) {
    const apptInvoice = await BillingService.getInvoiceForAppointment(appointmentId);
    if (apptInvoice) {
      const paidCheck = await query(
        'SELECT COALESCE(SUM(amount), 0) as paid FROM payments WHERE invoice_id = $1',
        [apptInvoice.id]
      );
      const alreadyPaid = parseFloat(paidCheck.rows[0]?.paid || 0);
      if (BillingService.isFullyPaid(apptInvoice, alreadyPaid)) {
        return res.status(400).json({ success: false, message: 'This visit is already fully paid' });
      }
      invoice = apptInvoice;
    } else {
      invoice = await ensureInvoiceForAppointment(appointmentId, req.user.hospital_id);
    }
  } else {
    invoice = await BillingService.findPendingInvoice({
      hospitalId: req.user.hospital_id,
      doctorId,
      patientId,
      appointmentId: null,
    });
  }

  if (!invoice) {
    const doctor = await query('SELECT consultation_fee FROM doctors WHERE id = $1', [doctorId]);
    const defaultFee = Number.isFinite(payAmount) && payAmount > 0
      ? payAmount
      : parseFloat(doctor.rows[0]?.consultation_fee) || 500;
    invoice = await BillingService.createInvoiceAtAmount({
      hospitalId: req.user.hospital_id,
      appointmentId: appointmentId || null,
      patientId,
      doctorId,
      amount: defaultFee,
    });
  } else if (Number.isFinite(payAmount) && payAmount > 0 && invoice.status === 'pending') {
    const paidCheck = await query(
      'SELECT COALESCE(SUM(amount), 0) as paid FROM payments WHERE invoice_id = $1',
      [invoice.id]
    );
    const alreadyPaid = parseFloat(paidCheck.rows[0]?.paid || 0);
    if (alreadyPaid <= 0) {
      invoice = await BillingService.setCustomInvoiceAmount(invoice.id, payAmount) || invoice;
    }
  } else if (invoice.status === 'paid') {
    await query(`UPDATE invoices SET status = 'partial' WHERE id = $1`, [invoice.id]);
    invoice = { ...invoice, status: 'partial' };
  }

  await assertCanCollectInvoice(req, invoice);

  const paidBefore = await query(
    'SELECT COALESCE(SUM(amount), 0) as paid FROM payments WHERE invoice_id = $1',
    [invoice.id]
  );
  const alreadyPaid = parseFloat(paidBefore.rows[0]?.paid || 0);
  const due = parseFloat(invoice.total_amount);
  if (BillingService.isFullyPaid(invoice, alreadyPaid)) {
    return res.status(400).json({ success: false, message: 'This visit is already fully paid' });
  }

  const toCollect = Number.isFinite(payAmount) && payAmount > 0 ? payAmount : Math.max(0, due - alreadyPaid);

  const result = await BillingService.collectPayment({
    invoiceId: invoice.id,
    amount: toCollect,
    paymentMethod: paymentMethod || 'cash',
    collectedBy: req.user.id,
    transactionId,
    notes,
  });

  res.json({
    success: true,
    data: { ...result, invoiceId: invoice.id, invoiceNumber: invoice.invoice_number },
    message: 'Payment collected',
  });
});

exports.getPatientBill = asyncHandler(async (req, res) => {
  const { patientId } = req.params;
  const { appointmentId } = req.query;
  const doctorId = await resolveCollectorDoctorId(req);

  if (req.user.role === 'doctor') {
    const hasReceptionist = await doctorHasActiveReceptionist(req.user.doctor_id);
    if (hasReceptionist) {
      return res.status(403).json({
        success: false,
        message: 'Payment collection is handled by your receptionist',
        data: { paymentHandledByReceptionist: true },
      });
    }
  }

  const patient = await query(
    'SELECT id, first_name, last_name, visit_count FROM patients WHERE id = $1 AND hospital_id = $2',
    [patientId, req.user.hospital_id]
  );
  if (patient.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Patient not found' });
  }

  let invoice = null;
  let paidInvoice = null;
  let totalPaid = 0;
  let paymentCount = 0;
  let payments = [];

  if (appointmentId) {
    const apptInvoice = await BillingService.getInvoiceForAppointment(appointmentId);
    if (apptInvoice) {
      const paidResult = await query(
        `SELECT COALESCE(SUM(amount), 0) as paid, COUNT(*)::int as cnt
         FROM payments WHERE invoice_id = $1`,
        [apptInvoice.id]
      );
      totalPaid = parseFloat(paidResult.rows[0]?.paid || 0);
      paymentCount = paidResult.rows[0]?.cnt || 0;
      if (paymentCount > 0) {
        const history = await query(
          `SELECT amount, payment_method, created_at
           FROM payments WHERE invoice_id = $1 ORDER BY created_at DESC LIMIT 5`,
          [apptInvoice.id]
        );
        payments = history.rows;
      }
      if (BillingService.isFullyPaid(apptInvoice, totalPaid)) {
        paidInvoice = apptInvoice;
      } else if (apptInvoice.status === 'pending' || apptInvoice.status === 'partial' || apptInvoice.status === 'paid') {
        invoice = apptInvoice.status === 'paid'
          ? { ...apptInvoice, status: 'partial' }
          : apptInvoice;
      }
    }
  } else {
    invoice = await BillingService.findPendingInvoice({
      hospitalId: req.user.hospital_id,
      doctorId,
      patientId,
      appointmentId: null,
    });
    if (invoice?.id) {
      const paidResult = await query(
        `SELECT COALESCE(SUM(amount), 0) as paid, COUNT(*)::int as cnt
         FROM payments WHERE invoice_id = $1`,
        [invoice.id]
      );
      totalPaid = parseFloat(paidResult.rows[0]?.paid || 0);
      paymentCount = paidResult.rows[0]?.cnt || 0;
      if (BillingService.isFullyPaid(invoice, totalPaid)) {
        paidInvoice = invoice;
        invoice = null;
      } else if (paymentCount > 0) {
        const history = await query(
          `SELECT amount, payment_method, created_at
           FROM payments WHERE invoice_id = $1 ORDER BY created_at DESC LIMIT 5`,
          [invoice.id]
        );
        payments = history.rows;
      }
    }
  }

  const doctor = await query('SELECT consultation_fee FROM doctors WHERE id = $1', [doctorId]);
  const suggestedFee = parseFloat(doctor.rows[0]?.consultation_fee) || 500;
  const { visitCount, discountPercent } = await BillingService.calculateDiscount(
    patientId,
    doctorId,
    req.user.hospital_id
  );
  const autoCalculatedDue = discountPercent > 0
    ? Math.round((suggestedFee - (suggestedFee * discountPercent) / 100) * 100) / 100
    : null;

  const totalDue = invoice ? parseFloat(invoice.total_amount) : (paidInvoice ? parseFloat(paidInvoice.total_amount) : null);
  const remaining = totalDue != null ? Math.max(0, totalDue - totalPaid) : null;
  const isFullyPaid = !!paidInvoice;

  res.json({
    success: true,
    data: {
      patient: patient.rows[0],
      invoice: isFullyPaid ? null : invoice,
      paidInvoice: paidInvoice ? {
        id: paidInvoice.id,
        invoice_number: paidInvoice.invoice_number,
        total_amount: paidInvoice.total_amount,
      } : null,
      suggestedFee,
      visitCount,
      loyaltyDiscountPercent: discountPercent,
      autoCalculatedDue,
      canCollect: !isFullyPaid,
      isFullyPaid,
      totalPaid,
      paymentCount,
      remaining,
      payments,
    },
  });
});

exports.getDoctorInvoices = asyncHandler(async (req, res) => {
  const { q, status, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  let where = 'WHERE i.hospital_id = $1 AND i.doctor_id = $2';
  const params = [req.user.hospital_id, req.user.doctor_id];

  if (status) {
    params.push(status);
    where += ` AND i.status = $${params.length}`;
  }
  if (q) {
    params.push(`%${q}%`);
    where += ` AND (i.invoice_number ILIKE $${params.length} OR p.first_name ILIKE $${params.length} OR p.last_name ILIKE $${params.length})`;
  }

  params.push(limit, offset);
  const result = await query(
    `SELECT i.*, p.first_name as patient_first, p.last_name as patient_last
     FROM invoices i
     JOIN patients p ON p.id = i.patient_id
     ${where}
     ORDER BY i.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ success: true, data: result.rows });
});

exports.createWalkIn = asyncHandler(async (req, res) => {
  let { patientId, doctorId, appointmentDate, appointmentTime, isEmergency, emergencyReason } = req.body;
  doctorId = doctorId || req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
  const datePart = formatDatePart(appointmentDate);
  const isEmergencyWalkIn = isEmergency === true || isEmergency === 'true';
  let timePart;
  let apptType = 'walk_in';
  let notes = null;

  const patient = await query(
    'SELECT id FROM patients WHERE id = $1 AND hospital_id = $2',
    [patientId, req.user.hospital_id]
  );
  if (patient.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Patient not found in this hospital' });
  }

  const doctor = await query(
    'SELECT id FROM doctors WHERE id = $1 AND hospital_id = $2',
    [doctorId, req.user.hospital_id]
  );
  if (doctor.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Doctor not found in this hospital' });
  }

  const existingAppt = await getActiveAppointmentWithDoctorOnDate(patientId, datePart, doctorId);
  if (existingAppt) {
    return res.status(409).json({
      success: false,
      message: 'This patient already has an appointment with this doctor on this date.',
    });
  }

  if (isEmergencyWalkIn) {
    if (datePart !== getLocalDateStr()) {
      return res.status(400).json({ success: false, message: 'Emergency walk-in is only allowed for today' });
    }
    timePart = await findNextAvailableTime(doctorId, datePart);
    apptType = 'emergency';
    notes = emergencyReason?.trim() ? `Emergency: ${emergencyReason.trim()}` : 'Emergency walk-in';
  } else {
    timePart = normalizeAppointmentTime(appointmentTime);

    if (isPastDate(datePart)) {
      return res.status(400).json({ success: false, message: 'Cannot register walk-in for a past date' });
    }

    if (isPastSlot(datePart, timePart)) {
      return res.status(400).json({ success: false, message: 'Cannot register walk-in for a past time slot' });
    }

    const doctorSlot = await query('SELECT slot_duration FROM doctors WHERE id = $1', [doctorId]);
    const slotDuration = doctorSlot.rows[0]?.slot_duration || 15;
    const blockMsg = await breakService.checkSlotBlocked(doctorId, datePart, timePart, slotDuration);
    if (blockMsg) {
      return res.status(409).json({ success: false, message: blockMsg });
    }
  }

  const doctorSlot = await query('SELECT slot_duration FROM doctors WHERE id = $1', [doctorId]);
  const slotDuration = doctorSlot.rows[0]?.slot_duration || 15;
  const timeConflict = await getPatientTimeConflictOnDate(patientId, datePart, timePart, slotDuration);
  if (timeConflict) {
    return res.status(409).json({
      success: false,
      message: formatConflictTimeMessage(timeConflict),
    });
  }

  const appt = await query(
    `INSERT INTO appointments (hospital_id, patient_id, doctor_id, appointment_date, appointment_time, type, notes, booked_by, status)
     SELECT $1, $2, $3, $4::date, $5::time, $6, $7, $8, 'confirmed'
     WHERE NOT EXISTS (
       SELECT 1 FROM appointments
       WHERE doctor_id = $3 AND appointment_date = $4::date AND appointment_time = $5::time
         AND status IN ${SLOT_BLOCKING_STATUSES}
     )
     RETURNING *`,
    [req.user.hospital_id, patientId, doctorId, datePart, timePart, apptType, notes, req.user.id]
  );

  if (appt.rows.length === 0) {
    return res.status(409).json({ success: false, message: 'Slot already booked. Please choose another time.' });
  }

  const queueInfo = isEmergencyWalkIn
    ? await QueueService.assignEmergencyQueueNumber(appt.rows[0].id, doctorId, datePart)
    : await QueueService.assignQueueNumber(appt.rows[0].id, doctorId, datePart);
  await broadcastQueue(doctorId, datePart);
  res.status(201).json({
    success: true,
    data: { ...appt.rows[0], ...queueInfo },
    message: isEmergencyWalkIn ? 'Emergency walk-in registered — patient prioritized in queue' : 'Walk-in registered',
  });
});

exports.receptionRegisterPatient = asyncHandler(async (req, res) => {
  const bcrypt = require('bcryptjs');
  const { email, firstName, lastName, age, gender, phone, address, bloodGroup } = req.body;
  const hospitalId = req.user.hospital_id;

  if (!firstName?.trim() || !lastName?.trim() || !phone?.trim()) {
    return res.status(400).json({ success: false, message: 'First name, last name, and phone are required' });
  }

  const patientEmail = (email || `${phone.replace(/\D/g, '')}@walkin.local`).toLowerCase();
  const existing = await query(
    'SELECT id FROM users WHERE email = $1 AND hospital_id = $2',
    [patientEmail, hospitalId]
  );
  if (existing.rows.length > 0) {
    return res.status(409).json({ success: false, message: 'A patient with this email or phone already exists' });
  }

  const passwordHash = await bcrypt.hash('Password@123', 12);
  const userResult = await query(
    `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
     VALUES ($1, $2, $3, 'patient', true) RETURNING id, email`,
    [hospitalId, patientEmail, passwordHash]
  );

  const patientResult = await query(
    `INSERT INTO patients (user_id, hospital_id, first_name, last_name, age, gender, phone, address, blood_group)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [userResult.rows[0].id, hospitalId, firstName.trim(), lastName.trim(), age || null, gender || null,
      phone.trim(), address || null, bloodGroup || null]
  );

  res.status(201).json({
    success: true,
    data: { ...patientResult.rows[0], email: userResult.rows[0].email },
    message: 'Patient registered successfully. Share login credentials securely with the patient.',
  });
});

exports.searchPatients = asyncHandler(async (req, res) => {
  const { q, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  const result = await query(
    `SELECT p.*, u.email FROM patients p JOIN users u ON u.id = p.user_id
     WHERE p.hospital_id = $1 AND (p.first_name ILIKE $2 OR p.last_name ILIKE $2 OR p.phone ILIKE $2 OR u.email ILIKE $2)
     ORDER BY p.first_name LIMIT $3 OFFSET $4`,
    [req.user.hospital_id, `%${q}%`, limit, offset]
  );
  res.json({ success: true, data: result.rows });
});

exports.getReceptionDashboard = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
  const today = req.query.date ? formatDatePart(req.query.date) : getLocalDateStr();

  const stats = await query(
    `SELECT
      SUM(CASE WHEN appointment_date = $3 AND type = 'walk_in' THEN 1 ELSE 0 END)::int as walk_ins_today,
      SUM(CASE WHEN appointment_date = $3 THEN 1 ELSE 0 END)::int as appointments_today,
      SUM(CASE WHEN appointment_date = $3 AND status IN ('confirmed','waiting','scheduled','in_progress') THEN 1 ELSE 0 END)::int as in_queue,
      (SELECT COALESCE(SUM(amount), 0) FROM payments pay
         JOIN invoices inv ON inv.id = pay.invoice_id
         WHERE inv.doctor_id = $2 AND pay.created_at::date = $3) as payments_today,
      (SELECT COUNT(*)::int FROM invoices WHERE doctor_id = $2 AND status = 'pending') as pending_payments
     FROM appointments WHERE hospital_id = $1 AND doctor_id = $2`,
    [hospitalId, doctorId, today]
  );

  const doctor = await query(
    `SELECT d.first_name, d.last_name, s.name as specialization
     FROM doctors d LEFT JOIN specializations s ON s.id = d.specialization_id WHERE d.id = $1`,
    [doctorId]
  );

  res.json({
    success: true,
    data: {
      ...stats.rows[0],
      assignedDoctor: doctor.rows[0] || null,
      doctorId,
    },
  });
});

exports.getReceptionAppointments = asyncHandler(async (req, res) => {
  const { date, status, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
  const params = [req.user.hospital_id, doctorId];
  let where = 'WHERE a.hospital_id = $1 AND a.doctor_id = $2';

  if (date) {
    params.push(date);
    where += ` AND a.appointment_date = $${params.length}`;
  }
  if (status) {
    params.push(status);
    where += ` AND a.status = $${params.length}`;
  }

  params.push(limit, offset);
  const result = await query(
    `SELECT a.*, p.first_name as patient_first, p.last_name as patient_last, p.phone as patient_phone,
            d.first_name as doctor_first, d.last_name as doctor_last
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     ${where}
     ORDER BY a.appointment_date DESC, a.appointment_time DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ success: true, data: result.rows });
});

exports.getReceptionQueue = asyncHandler(async (req, res) => {
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
  const sessionDate = req.query.date ? formatDatePart(req.query.date) : getLocalDateStr();
  const data = await QueueService.getDoctorQueue(doctorId, sessionDate);
  res.json({ success: true, data: { ...data, doctorId } });
});

exports.receptionCancelAppointment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);

  const appt = await query(
    `SELECT * FROM appointments WHERE id = $1 AND hospital_id = $2 AND doctor_id = $3`,
    [id, req.user.hospital_id, doctorId]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }
  if (['completed', 'cancelled'].includes(appt.rows[0].status)) {
    return res.status(400).json({ success: false, message: 'Cannot cancel this appointment' });
  }

  await query(
    `UPDATE appointments
     SET status = 'cancelled', cancellation_reason = $1, queue_number = NULL, estimated_time = NULL, updated_at = NOW()
     WHERE id = $2`,
    [reason || 'Cancelled by reception', id]
  );
  await QueueService.reorderQueueBySlot(appt.rows[0].doctor_id, appt.rows[0].appointment_date);
  await broadcastQueue(appt.rows[0].doctor_id, appt.rows[0].appointment_date);

  res.json({ success: true, message: 'Appointment cancelled' });
});

exports.getReceptionInvoices = asyncHandler(async (req, res) => {
  const { q, status, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
  let where = 'WHERE i.hospital_id = $1 AND i.doctor_id = $2';
  const params = [req.user.hospital_id, doctorId];

  if (status) {
    params.push(status);
    where += ` AND i.status = $${params.length}`;
  }

  if (q) {
    params.push(`%${q}%`);
    where += ` AND (i.invoice_number ILIKE $${params.length} OR p.first_name ILIKE $${params.length} OR p.last_name ILIKE $${params.length})`;
  }

  params.push(limit, offset);
  const result = await query(
    `SELECT i.*, p.first_name as patient_first, p.last_name as patient_last,
            d.first_name as doctor_first, d.last_name as doctor_last
     FROM invoices i
     JOIN patients p ON p.id = i.patient_id
     LEFT JOIN doctors d ON d.id = i.doctor_id
     ${where}
     ORDER BY i.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({ success: true, data: result.rows });
});

exports.receptionCallNext = asyncHandler(async (req, res) => {
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
  const date = req.query.date ? formatDatePart(req.query.date) : getLocalDateStr();

  const result = await QueueService.callNext(doctorId, date);
  await websocketService.sendQueueTurnAlerts(doctorId, date, result.currentServing);
  await broadcastQueue(doctorId, date);
  res.json({ success: true, data: result });
});

exports.receptionSkipPatient = asyncHandler(async (req, res) => {
  const { appointmentId } = req.body;
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);

  const appt = await query(
    `SELECT doctor_id, appointment_date FROM appointments WHERE id = $1 AND doctor_id = $2`,
    [appointmentId, doctorId]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }

  await query(
    `UPDATE appointments SET status = 'skipped', queue_number = NULL, estimated_time = NULL, updated_at = NOW() WHERE id = $1`,
    [appointmentId]
  );
  const date = formatDatePart(appt.rows[0].appointment_date);
  await QueueService.reorderQueueBySlot(doctorId, date);
  await broadcastQueue(doctorId, date);
  res.json({ success: true, message: 'Patient skipped' });
});

exports.receptionCompletePatient = asyncHandler(async (req, res) => {
  const { appointmentId } = req.body;
  const doctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);

  const appt = await query(
    `SELECT appointment_date FROM appointments WHERE id = $1 AND doctor_id = $2`,
    [appointmentId, doctorId]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }

  const date = formatDatePart(appt.rows[0].appointment_date);
  const result = await QueueService.completePatient(doctorId, date, appointmentId);
  const invoice = await ensureInvoiceForAppointment(appointmentId, req.user.hospital_id);
  await NotificationService.notifyQueueUpdate(doctorId, date);
  await broadcastQueue(doctorId, date);
  res.json({ success: true, data: { ...result, invoice } });
});

exports.adminListDoctors = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const result = await query(
    `SELECT d.id, d.first_name, d.last_name, d.phone, d.consultation_fee, d.is_available,
            u.email, u.is_active, s.name as specialization, dept.name as department
     FROM doctors d
     JOIN users u ON u.id = d.user_id
     LEFT JOIN specializations s ON s.id = d.specialization_id
     LEFT JOIN departments dept ON dept.id = d.department_id
     WHERE d.hospital_id = $1
     ORDER BY d.first_name, d.last_name`,
    [hospitalId]
  );
  res.json({ success: true, data: result.rows });
});

exports.adminCreateDoctor = asyncHandler(async (req, res) => {
  const bcrypt = require('bcryptjs');
  const hospitalId = req.user.hospital_id;
  const {
    email, password, firstName, lastName, phone, specializationId,
    consultationFee, departmentId, bio,
  } = req.body;

  if (!email?.trim() || !password || !firstName?.trim() || !lastName?.trim() || !specializationId) {
    return res.status(400).json({
      success: false,
      message: 'Email, password, first name, last name, and specialization are required',
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await query(
    'SELECT id FROM users WHERE email = $1 AND hospital_id = $2',
    [normalizedEmail, hospitalId]
  );
  if (existing.rows.length > 0) {
    return res.status(409).json({ success: false, message: 'Email already registered' });
  }

  let deptId = departmentId;
  if (!deptId) {
    const dept = await query(
      'SELECT id FROM departments WHERE hospital_id = $1 ORDER BY created_at LIMIT 1',
      [hospitalId]
    );
    if (dept.rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No department found for this hospital' });
    }
    deptId = dept.rows[0].id;
  }

  const specCheck = await query('SELECT id FROM specializations WHERE id = $1', [specializationId]);
  if (specCheck.rows.length === 0) {
    return res.status(400).json({ success: false, message: 'Invalid specialization' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userResult = await query(
    `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
     VALUES ($1, $2, $3, 'doctor', true) RETURNING id, email`,
    [hospitalId, normalizedEmail, passwordHash]
  );

  const doctorResult = await query(
    `INSERT INTO doctors (user_id, hospital_id, department_id, specialization_id, first_name, last_name,
      phone, bio, consultation_fee, avg_consultation_minutes, rating, total_reviews, slot_duration)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 12, 0, 0, 15) RETURNING *`,
    [
      userResult.rows[0].id, hospitalId, deptId, specializationId,
      firstName.trim(), lastName.trim(), phone?.trim() || null,
      bio?.trim() || null,
      consultationFee || 500,
    ]
  );

  const doctorId = doctorResult.rows[0].id;
  for (let day = 1; day <= 6; day++) {
    await query(
      `INSERT INTO doctor_schedules (doctor_id, day_of_week, is_working, morning_start, morning_end,
        lunch_start, lunch_end, evening_start, evening_end)
       VALUES ($1, $2, true, '09:00', '13:00', '13:00', '14:00', '14:00', '18:00')`,
      [doctorId, day]
    );
  }

  res.status(201).json({
    success: true,
    message: 'Doctor created successfully',
    data: {
      ...doctorResult.rows[0],
      email: userResult.rows[0].email,
      loginId: userResult.rows[0].email,
    },
  });
});

exports.adminDeactivateDoctor = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const { id } = req.params;

  const doctor = await query(
    `SELECT d.id, d.user_id, u.is_active
     FROM doctors d
     JOIN users u ON u.id = d.user_id
     WHERE d.id = $1 AND d.hospital_id = $2`,
    [id, hospitalId]
  );
  if (doctor.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Doctor not found' });
  }
  if (!doctor.rows[0].is_active) {
    return res.status(400).json({ success: false, message: 'Doctor is already inactive' });
  }

  await query('UPDATE users SET is_active = false WHERE id = $1', [doctor.rows[0].user_id]);
  await query('UPDATE doctors SET is_available = false WHERE id = $1', [id]);

  res.json({ success: true, message: 'Doctor deactivated successfully' });
});

exports.adminActivateDoctor = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const { id } = req.params;

  const doctor = await query(
    `SELECT d.id, d.user_id, u.is_active
     FROM doctors d
     JOIN users u ON u.id = d.user_id
     WHERE d.id = $1 AND d.hospital_id = $2`,
    [id, hospitalId]
  );
  if (doctor.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Doctor not found' });
  }
  if (doctor.rows[0].is_active) {
    return res.status(400).json({ success: false, message: 'Doctor is already active' });
  }

  await query('UPDATE users SET is_active = true WHERE id = $1', [doctor.rows[0].user_id]);
  await query('UPDATE doctors SET is_available = true WHERE id = $1', [id]);

  res.json({ success: true, message: 'Doctor activated successfully' });
});

exports.adminDeleteDoctor = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const { id } = req.params;

  const doctor = await query(
    `SELECT d.id, d.user_id FROM doctors d
     WHERE d.id = $1 AND d.hospital_id = $2`,
    [id, hospitalId]
  );
  if (doctor.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Doctor not found' });
  }

  const linked = await query(
    'SELECT COUNT(*)::int as cnt FROM invoices WHERE doctor_id = $1',
    [id]
  );
  if (linked.rows[0].cnt > 0) {
    return res.status(409).json({
      success: false,
      message: 'Cannot delete doctor with billing records. Set inactive instead.',
    });
  }

  await query('DELETE FROM users WHERE id = $1', [doctor.rows[0].user_id]);

  res.json({ success: true, message: 'Doctor permanently deleted' });
});

exports.adminListPatients = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const { q, page = 1, limit = 15 } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;
  const params = [hospitalId];
  let searchClause = '';
  if (q?.trim()) {
    params.push(`%${q.trim()}%`);
    searchClause = ` AND (p.first_name ILIKE $2 OR p.last_name ILIKE $2 OR u.email ILIKE $2 OR p.phone ILIKE $2)`;
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS count
     FROM patients p
     JOIN users u ON u.id = p.user_id
     WHERE p.hospital_id = $1${searchClause}`,
    params
  );
  const total = countResult.rows[0]?.count || 0;

  params.push(limitNum, offset);
  const result = await query(
    `SELECT p.id, p.first_name, p.last_name, p.age, p.gender, p.phone, p.blood_group, p.address,
            u.email, u.is_active, u.created_at,
            (SELECT COUNT(*)::int FROM appointments a WHERE a.patient_id = p.id AND a.status = 'completed') as visit_count
     FROM patients p
     JOIN users u ON u.id = p.user_id
     WHERE p.hospital_id = $1${searchClause}
     ORDER BY p.first_name, p.last_name
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 0,
    },
  });
});

exports.doctorListPatients = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const doctorId = req.user.doctor_id;
  const { q, page = 1, limit = 15 } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;
  const params = [hospitalId, doctorId];
  let searchClause = '';
  if (q?.trim()) {
    params.push(`%${q.trim()}%`);
    searchClause = ` AND (p.first_name ILIKE $3 OR p.last_name ILIKE $3 OR u.email ILIKE $3 OR p.phone ILIKE $3)`;
  }

  const countResult = await query(
    `SELECT COUNT(DISTINCT p.id)::int AS count
     FROM patients p
     JOIN users u ON u.id = p.user_id
     JOIN appointments a ON a.patient_id = p.id AND a.doctor_id = $2
     WHERE p.hospital_id = $1${searchClause}`,
    params
  );
  const total = countResult.rows[0]?.count || 0;

  params.push(limitNum, offset);
  const result = await query(
    `SELECT p.id, p.first_name, p.last_name, p.age, p.gender, p.phone, p.blood_group,
            u.email, u.is_active,
            COUNT(a.id)::int AS appointment_count,
            MAX(a.appointment_date) AS last_visit_date
     FROM patients p
     JOIN users u ON u.id = p.user_id
     JOIN appointments a ON a.patient_id = p.id AND a.doctor_id = $2
     WHERE p.hospital_id = $1${searchClause}
     GROUP BY p.id, p.first_name, p.last_name, p.age, p.gender, p.phone, p.blood_group, u.email, u.is_active
     ORDER BY last_visit_date DESC NULLS LAST, p.first_name, p.last_name
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 0,
    },
  });
});

exports.adminListReceptionists = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const { q, page = 1, limit = 15 } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;
  const params = [hospitalId];
  let searchClause = '';
  if (q?.trim()) {
    params.push(`%${q.trim()}%`);
    searchClause = ` AND (r.first_name ILIKE $2 OR r.last_name ILIKE $2 OR u.email ILIKE $2 OR r.phone ILIKE $2 OR d.first_name ILIKE $2 OR d.last_name ILIKE $2)`;
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS count
     FROM receptionists r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN doctors d ON d.id = r.doctor_id
     WHERE r.hospital_id = $1${searchClause}`,
    params
  );
  const total = countResult.rows[0]?.count || 0;

  params.push(limitNum, offset);
  const result = await query(
    `SELECT r.id, r.first_name, r.last_name, r.phone, u.email, u.is_active,
            d.id as doctor_id, d.first_name as doctor_first, d.last_name as doctor_last,
            s.name as specialization
     FROM receptionists r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN doctors d ON d.id = r.doctor_id
     LEFT JOIN specializations s ON s.id = d.specialization_id
     WHERE r.hospital_id = $1${searchClause}
     ORDER BY r.first_name, r.last_name
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 0,
    },
  });
});

exports.adminCreateReceptionist = asyncHandler(async (req, res) => {
  const bcrypt = require('bcryptjs');
  const hospitalId = req.user.hospital_id;
  const { email, password, firstName, lastName, phone, doctorId } = req.body;

  if (!email?.trim() || !password || !firstName?.trim() || !lastName?.trim() || !doctorId) {
    return res.status(400).json({
      success: false,
      message: 'Email, password, first name, last name, and assigned doctor are required',
    });
  }

  const doctor = await query(
    'SELECT id FROM doctors WHERE id = $1 AND hospital_id = $2',
    [doctorId, hospitalId]
  );
  if (doctor.rows.length === 0) {
    return res.status(400).json({ success: false, message: 'Selected doctor not found in this hospital' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await query(
    'SELECT id FROM users WHERE email = $1 AND hospital_id = $2',
    [normalizedEmail, hospitalId]
  );
  if (existing.rows.length > 0) {
    return res.status(409).json({ success: false, message: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userResult = await query(
    `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
     VALUES ($1, $2, $3, 'receptionist', true) RETURNING id, email`,
    [hospitalId, normalizedEmail, passwordHash]
  );

  const recResult = await query(
    `INSERT INTO receptionists (user_id, hospital_id, doctor_id, first_name, last_name, phone)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [
      userResult.rows[0].id, hospitalId, doctorId,
      firstName.trim(), lastName.trim(), phone?.trim() || null,
    ]
  );

  const assigned = await query(
    `SELECT d.first_name, d.last_name, s.name as specialization
     FROM doctors d LEFT JOIN specializations s ON s.id = d.specialization_id WHERE d.id = $1`,
    [doctorId]
  );
  const doc = assigned.rows[0] || {};

  res.status(201).json({
    success: true,
    message: 'Receptionist created successfully',
    data: {
      ...recResult.rows[0],
      email: userResult.rows[0].email,
      loginId: userResult.rows[0].email,
      doctor_first: doc.first_name,
      doctor_last: doc.last_name,
      specialization: doc.specialization,
    },
  });
});

exports.adminUpdateReceptionist = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { doctorId } = req.body;
  const hospitalId = req.user.hospital_id;

  if (!doctorId) {
    return res.status(400).json({ success: false, message: 'Assigned doctor is required' });
  }

  const rec = await query(
    'SELECT id, doctor_id FROM receptionists WHERE id = $1 AND hospital_id = $2',
    [id, hospitalId]
  );
  if (rec.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Receptionist not found' });
  }

  const doctor = await query(
    'SELECT id FROM doctors WHERE id = $1 AND hospital_id = $2',
    [doctorId, hospitalId]
  );
  if (doctor.rows.length === 0) {
    return res.status(400).json({ success: false, message: 'Selected doctor not found in this hospital' });
  }

  if (rec.rows[0].doctor_id === doctorId) {
    return res.json({ success: true, message: 'Assigned doctor unchanged' });
  }

  await query(
    'UPDATE receptionists SET doctor_id = $1, updated_at = NOW() WHERE id = $2',
    [doctorId, id]
  );

  const updated = await query(
    `SELECT r.id, r.first_name, r.last_name, r.phone, u.email, u.is_active,
            d.id as doctor_id, d.first_name as doctor_first, d.last_name as doctor_last,
            s.name as specialization
     FROM receptionists r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN doctors d ON d.id = r.doctor_id
     LEFT JOIN specializations s ON s.id = d.specialization_id
     WHERE r.id = $1`,
    [id]
  );

  res.json({
    success: true,
    message: 'Assigned doctor updated',
    data: updated.rows[0],
  });
});

exports.adminDeactivateReceptionist = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const rec = await query(
    `SELECT r.id, r.user_id, u.is_active
     FROM receptionists r JOIN users u ON u.id = r.user_id
     WHERE r.id = $1 AND r.hospital_id = $2`,
    [id, req.user.hospital_id]
  );
  if (rec.rows.length === 0) return res.status(404).json({ success: false, message: 'Receptionist not found' });
  if (!rec.rows[0].is_active) return res.status(400).json({ success: false, message: 'Receptionist is already inactive' });
  await query('UPDATE users SET is_active = false WHERE id = $1', [rec.rows[0].user_id]);
  res.json({ success: true, message: 'Receptionist deactivated' });
});

exports.adminActivateReceptionist = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const rec = await query(
    `SELECT r.id, r.user_id, u.is_active
     FROM receptionists r JOIN users u ON u.id = r.user_id
     WHERE r.id = $1 AND r.hospital_id = $2`,
    [id, req.user.hospital_id]
  );
  if (rec.rows.length === 0) return res.status(404).json({ success: false, message: 'Receptionist not found' });
  if (rec.rows[0].is_active) return res.status(400).json({ success: false, message: 'Receptionist is already active' });
  await query('UPDATE users SET is_active = true WHERE id = $1', [rec.rows[0].user_id]);
  res.json({ success: true, message: 'Receptionist activated' });
});

exports.adminDeleteReceptionist = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const rec = await query(
    'SELECT r.id, r.user_id FROM receptionists r WHERE r.id = $1 AND r.hospital_id = $2',
    [id, req.user.hospital_id]
  );
  if (rec.rows.length === 0) return res.status(404).json({ success: false, message: 'Receptionist not found' });
  await query('DELETE FROM users WHERE id = $1', [rec.rows[0].user_id]);
  res.json({ success: true, message: 'Receptionist deleted' });
});

exports.getAdminDashboard = asyncHandler(async (req, res) => {
  const hospitalId = req.user.hospital_id;
  const today = new Date().toISOString().split('T')[0];

  const stats = await query(
    `SELECT
      (SELECT COUNT(*) FROM doctors WHERE hospital_id = $1) as total_doctors,
      (SELECT COUNT(*) FROM patients WHERE hospital_id = $1) as total_patients,
      (SELECT COUNT(*) FROM appointments WHERE hospital_id = $1 AND appointment_date = $2) as today_appointments,
      (SELECT COUNT(*) FROM appointments WHERE hospital_id = $1 AND appointment_date = $2 AND status = 'completed') as completed,
      (SELECT COUNT(*) FROM appointments WHERE hospital_id = $1 AND appointment_date = $2 AND status = 'cancelled') as cancelled,
      (SELECT COALESCE(SUM(total_amount), 0) FROM invoices WHERE hospital_id = $1 AND status = 'paid') as total_revenue`,
    [hospitalId, today]
  );

  const monthlyRevenue = await query(
    `SELECT DATE_TRUNC('month', created_at) as month, SUM(total_amount) as revenue
     FROM invoices WHERE hospital_id = $1 AND status = 'paid'
     GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
    [hospitalId]
  );

  const patientGrowth = await query(
    `SELECT DATE_TRUNC('month', created_at) as month, COUNT(*) as count
     FROM patients WHERE hospital_id = $1 GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
    [hospitalId]
  );

  const doctorPerformance = await query(
    `SELECT d.first_name, d.last_name, COUNT(a.id) as appointments,
            COALESCE(AVG(r.rating), d.rating) as rating
     FROM doctors d
     LEFT JOIN appointments a ON a.doctor_id = d.id AND a.status = 'completed'
     LEFT JOIN reviews r ON r.doctor_id = d.id
     WHERE d.hospital_id = $1 GROUP BY d.id ORDER BY appointments DESC LIMIT 10`,
    [hospitalId]
  );

  res.json({
    success: true,
    data: {
      stats: stats.rows[0],
      charts: { monthlyRevenue: monthlyRevenue.rows, patientGrowth: patientGrowth.rows, doctorPerformance: doctorPerformance.rows },
    },
  });
});

async function writeAuditLog(req, action, entityType, entityId, oldValues = null, newValues = null) {
  await query(
    `INSERT INTO audit_logs (hospital_id, user_id, action, entity_type, entity_id, old_values, new_values)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [req.user.hospital_id, req.user.id, action, entityType, entityId, oldValues, newValues]
  );
}

exports.adminGetHospital = asyncHandler(async (req, res) => {
  const { getPublicHospitalPayload } = require('../utils/hospitalBranding');
  const result = await query(
    `SELECT id, name, slug, address, phone, email, timezone, logo_url, settings FROM hospitals WHERE id = $1`,
    [req.user.hospital_id]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }
  const hospital = result.rows[0];
  res.json({
    success: true,
    data: {
      ...hospital,
      branding: getPublicHospitalPayload(hospital).branding,
    },
  });
});

exports.adminUpdateHospital = asyncHandler(async (req, res) => {
  const { name, address, phone, email, timezone } = req.body;
  const old = await query('SELECT name, address, phone, email, timezone FROM hospitals WHERE id = $1', [req.user.hospital_id]);
  await query(
    `UPDATE hospitals SET
       name = COALESCE($1, name), address = COALESCE($2, address),
       phone = COALESCE($3, phone), email = COALESCE($4, email),
       timezone = COALESCE($5, timezone), updated_at = NOW()
     WHERE id = $6`,
    [name?.trim(), address?.trim(), phone?.trim(), email?.trim(), timezone?.trim(), req.user.hospital_id]
  );
  await writeAuditLog(req, 'update', 'hospital', req.user.hospital_id, old.rows[0], req.body);
  const updated = await query(
    `SELECT id, name, slug, address, phone, email, timezone, settings FROM hospitals WHERE id = $1`,
    [req.user.hospital_id]
  );
  res.json({ success: true, message: 'Hospital settings updated', data: updated.rows[0] });
});

exports.adminUpdateHospitalBranding = asyncHandler(async (req, res) => {
  const {
    parseSettings,
    normalizeWhyChoosePoints,
    normalizeStats,
    normalizeServices,
    normalizeOpeningHours,
    normalizeTestimonials,
    normalizeAccreditations,
    normalizeQuickHelplines,
    normalizeQuickLinks,
    normalizeFacilities,
    normalizePatientGuideSteps,
    normalizeHealthSchemes,
    normalizeLeadership,
    normalizeImportantLinks,
    normalizeSocialLinks,
    normalizePortalCards,
    normalizeOptionalUrl,
  } = require('../utils/hospitalBranding');
  const body = req.body;

  const current = await query('SELECT settings FROM hospitals WHERE id = $1', [req.user.hospital_id]);
  const settings = parseSettings(current.rows[0]?.settings);

  settings.branding = {
    ...(settings.branding || {}),
    ...(body.welcomeTitle !== undefined ? { welcomeTitle: String(body.welcomeTitle).trim() } : {}),
    ...(body.welcomeSubtitle !== undefined ? { welcomeSubtitle: String(body.welcomeSubtitle).trim() } : {}),
    ...(body.tagline !== undefined ? { tagline: String(body.tagline).trim() } : {}),
    ...(body.primaryColor !== undefined ? { primaryColor: String(body.primaryColor).trim() } : {}),
    ...(body.secondaryColor !== undefined ? { secondaryColor: String(body.secondaryColor).trim() } : {}),
    ...(body.landingTitle !== undefined ? { landingTitle: String(body.landingTitle).trim() } : {}),
    ...(body.landingSubtitle !== undefined ? { landingSubtitle: String(body.landingSubtitle).trim() } : {}),
    ...(body.landingTagline !== undefined ? { landingTagline: String(body.landingTagline).trim() } : {}),
    ...(body.whyChooseTitle !== undefined ? { whyChooseTitle: String(body.whyChooseTitle).trim() } : {}),
    ...(body.whyChooseSubtitle !== undefined ? { whyChooseSubtitle: String(body.whyChooseSubtitle).trim() } : {}),
    ...(body.showWhyChoose !== undefined ? { showWhyChoose: Boolean(body.showWhyChoose) } : {}),
    ...(body.whyChoosePoints !== undefined
      ? { whyChoosePoints: normalizeWhyChoosePoints(body.whyChoosePoints) }
      : {}),
    ...(body.showDoctorsOnLanding !== undefined
      ? { showDoctorsOnLanding: Boolean(body.showDoctorsOnLanding) }
      : {}),
    ...(body.doctorsTitle !== undefined ? { doctorsTitle: String(body.doctorsTitle).trim() } : {}),
    ...(body.doctorsSubtitle !== undefined ? { doctorsSubtitle: String(body.doctorsSubtitle).trim() } : {}),
    ...(body.featuredDoctorIds !== undefined
      ? { featuredDoctorIds: Array.isArray(body.featuredDoctorIds) ? body.featuredDoctorIds.filter(Boolean) : [] }
      : {}),
    ...(body.landingCtaText !== undefined ? { landingCtaText: String(body.landingCtaText).trim() } : {}),
    ...(body.landingSecondaryCtaText !== undefined
      ? { landingSecondaryCtaText: String(body.landingSecondaryCtaText).trim() }
      : {}),
    ...(body.landingFooterText !== undefined ? { landingFooterText: String(body.landingFooterText).trim() } : {}),
    ...(body.showEmergencyBar !== undefined ? { showEmergencyBar: Boolean(body.showEmergencyBar) } : {}),
    ...(body.showHero !== undefined ? { showHero: Boolean(body.showHero) } : {}),
    ...(body.aboutImageUrl !== undefined ? { aboutImageUrl: normalizeOptionalUrl(body.aboutImageUrl) } : {}),
    ...(body.emergencyLabel !== undefined ? { emergencyLabel: String(body.emergencyLabel).trim() } : {}),
    ...(body.emergencyPhone !== undefined ? { emergencyPhone: String(body.emergencyPhone).trim() } : {}),
    ...(body.showStats !== undefined ? { showStats: Boolean(body.showStats) } : {}),
    ...(body.statsTitle !== undefined ? { statsTitle: String(body.statsTitle).trim() } : {}),
    ...(body.statsSubtitle !== undefined ? { statsSubtitle: String(body.statsSubtitle).trim() } : {}),
    ...(body.stats !== undefined ? { stats: normalizeStats(body.stats) } : {}),
    ...(body.showAbout !== undefined ? { showAbout: Boolean(body.showAbout) } : {}),
    ...(body.aboutTitle !== undefined ? { aboutTitle: String(body.aboutTitle).trim() } : {}),
    ...(body.aboutText !== undefined ? { aboutText: String(body.aboutText).trim() } : {}),
    ...(body.aboutMission !== undefined ? { aboutMission: String(body.aboutMission).trim() } : {}),
    ...(body.showServices !== undefined ? { showServices: Boolean(body.showServices) } : {}),
    ...(body.servicesTitle !== undefined ? { servicesTitle: String(body.servicesTitle).trim() } : {}),
    ...(body.servicesSubtitle !== undefined ? { servicesSubtitle: String(body.servicesSubtitle).trim() } : {}),
    ...(body.services !== undefined ? { services: normalizeServices(body.services) } : {}),
    ...(body.showHours !== undefined ? { showHours: Boolean(body.showHours) } : {}),
    ...(body.hoursTitle !== undefined ? { hoursTitle: String(body.hoursTitle).trim() } : {}),
    ...(body.openingHours !== undefined ? { openingHours: normalizeOpeningHours(body.openingHours) } : {}),
    ...(body.showTestimonials !== undefined ? { showTestimonials: Boolean(body.showTestimonials) } : {}),
    ...(body.testimonialsTitle !== undefined ? { testimonialsTitle: String(body.testimonialsTitle).trim() } : {}),
    ...(body.testimonials !== undefined ? { testimonials: normalizeTestimonials(body.testimonials) } : {}),
    ...(body.showAccreditations !== undefined ? { showAccreditations: Boolean(body.showAccreditations) } : {}),
    ...(body.accreditations !== undefined ? { accreditations: normalizeAccreditations(body.accreditations) } : {}),
    ...(body.showAnnouncements !== undefined ? { showAnnouncements: Boolean(body.showAnnouncements) } : {}),
    ...(body.announcementsTitle !== undefined ? { announcementsTitle: String(body.announcementsTitle).trim() } : {}),
    ...(body.showContactSection !== undefined ? { showContactSection: Boolean(body.showContactSection) } : {}),
    ...(body.showContact !== undefined ? { showContact: Boolean(body.showContact) } : {}),
    ...(body.contactTitle !== undefined ? { contactTitle: String(body.contactTitle).trim() } : {}),
    ...(body.contactSubtitle !== undefined ? { contactSubtitle: String(body.contactSubtitle).trim() } : {}),
    ...(body.mapLink !== undefined ? { mapLink: String(body.mapLink).trim() } : {}),
    ...(body.showCtaBanner !== undefined ? { showCtaBanner: Boolean(body.showCtaBanner) } : {}),
    ...(body.ctaBannerTitle !== undefined ? { ctaBannerTitle: String(body.ctaBannerTitle).trim() } : {}),
    ...(body.ctaBannerText !== undefined ? { ctaBannerText: String(body.ctaBannerText).trim() } : {}),
    ...(body.ctaBannerButton !== undefined ? { ctaBannerButton: String(body.ctaBannerButton).trim() } : {}),
    ...(body.showQuickHelplines !== undefined ? { showQuickHelplines: Boolean(body.showQuickHelplines) } : {}),
    ...(body.quickHelplines !== undefined ? { quickHelplines: normalizeQuickHelplines(body.quickHelplines) } : {}),
    ...(body.showQuickLinks !== undefined ? { showQuickLinks: Boolean(body.showQuickLinks) } : {}),
    ...(body.quickLinksTitle !== undefined ? { quickLinksTitle: String(body.quickLinksTitle).trim() } : {}),
    ...(body.quickLinksSubtitle !== undefined ? { quickLinksSubtitle: String(body.quickLinksSubtitle).trim() } : {}),
    ...(body.quickLinks !== undefined ? { quickLinks: normalizeQuickLinks(body.quickLinks) } : {}),
    ...(body.showFacilities !== undefined ? { showFacilities: Boolean(body.showFacilities) } : {}),
    ...(body.facilitiesTitle !== undefined ? { facilitiesTitle: String(body.facilitiesTitle).trim() } : {}),
    ...(body.facilitiesSubtitle !== undefined ? { facilitiesSubtitle: String(body.facilitiesSubtitle).trim() } : {}),
    ...(body.facilities !== undefined ? { facilities: normalizeFacilities(body.facilities) } : {}),
    ...(body.showPatientGuide !== undefined ? { showPatientGuide: Boolean(body.showPatientGuide) } : {}),
    ...(body.patientGuideTitle !== undefined ? { patientGuideTitle: String(body.patientGuideTitle).trim() } : {}),
    ...(body.patientGuideSubtitle !== undefined ? { patientGuideSubtitle: String(body.patientGuideSubtitle).trim() } : {}),
    ...(body.patientGuideSteps !== undefined ? { patientGuideSteps: normalizePatientGuideSteps(body.patientGuideSteps) } : {}),
    ...(body.showHealthSchemes !== undefined ? { showHealthSchemes: Boolean(body.showHealthSchemes) } : {}),
    ...(body.healthSchemesTitle !== undefined ? { healthSchemesTitle: String(body.healthSchemesTitle).trim() } : {}),
    ...(body.healthSchemes !== undefined ? { healthSchemes: normalizeHealthSchemes(body.healthSchemes) } : {}),
    ...(body.showLeadership !== undefined ? { showLeadership: Boolean(body.showLeadership) } : {}),
    ...(body.leadershipTitle !== undefined ? { leadershipTitle: String(body.leadershipTitle).trim() } : {}),
    ...(body.leadershipSubtitle !== undefined ? { leadershipSubtitle: String(body.leadershipSubtitle).trim() } : {}),
    ...(body.leadership !== undefined ? { leadership: normalizeLeadership(body.leadership) } : {}),
    ...(body.showVision !== undefined ? { showVision: Boolean(body.showVision) } : {}),
    ...(body.visionTitle !== undefined ? { visionTitle: String(body.visionTitle).trim() } : {}),
    ...(body.visionText !== undefined ? { visionText: String(body.visionText).trim() } : {}),
    ...(body.showImportantLinks !== undefined ? { showImportantLinks: Boolean(body.showImportantLinks) } : {}),
    ...(body.importantLinks !== undefined ? { importantLinks: normalizeImportantLinks(body.importantLinks) } : {}),
    ...(body.showSocialLinks !== undefined ? { showSocialLinks: Boolean(body.showSocialLinks) } : {}),
    ...(body.socialLinks !== undefined ? { socialLinks: normalizeSocialLinks(body.socialLinks) } : {}),
    ...(body.showPortals !== undefined ? { showPortals: Boolean(body.showPortals) } : {}),
    ...(body.portalsTitle !== undefined ? { portalsTitle: String(body.portalsTitle).trim() } : {}),
    ...(body.portalsSubtitle !== undefined ? { portalsSubtitle: String(body.portalsSubtitle).trim() } : {}),
    ...(body.portalCards !== undefined ? { portalCards: normalizePortalCards(body.portalCards) } : {}),
  };

  await query(
    'UPDATE hospitals SET settings = $1::jsonb, updated_at = NOW() WHERE id = $2',
    [JSON.stringify(settings), req.user.hospital_id]
  );

  const updated = await query(
    'SELECT id, name, slug, logo_url, settings FROM hospitals WHERE id = $1',
    [req.user.hospital_id]
  );
  const { getPublicHospitalPayload } = require('../utils/hospitalBranding');

  res.json({
    success: true,
    message: 'Branding updated',
    data: {
      ...updated.rows[0],
      branding: getPublicHospitalPayload(updated.rows[0]).branding,
    },
  });
});

exports.adminUploadHospitalLogo = asyncHandler(async (req, res) => {
  const fs = require('fs');
  const path = require('path');
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Logo image is required' });
  }

  const logoUrl = `/uploads/hospitals/${req.user.hospital_id}/${req.file.filename}`;
  const existing = await query('SELECT logo_url FROM hospitals WHERE id = $1', [req.user.hospital_id]);

  if (existing.rows[0]?.logo_url && existing.rows[0].logo_url !== logoUrl) {
    const oldPath = path.join(__dirname, '../..', existing.rows[0].logo_url.replace(/^\//, ''));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  await query('UPDATE hospitals SET logo_url = $1, updated_at = NOW() WHERE id = $2', [logoUrl, req.user.hospital_id]);

  res.json({ success: true, message: 'Logo uploaded', data: { logoUrl } });
});

exports.adminUploadHospitalCover = asyncHandler(async (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const { parseSettings } = require('../utils/hospitalBranding');

  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Cover image is required' });
  }

  const coverImageUrl = `/uploads/hospitals/${req.user.hospital_id}/${req.file.filename}`;
  const current = await query('SELECT settings FROM hospitals WHERE id = $1', [req.user.hospital_id]);
  const settings = parseSettings(current.rows[0]?.settings);

  if (settings.branding?.coverImageUrl && settings.branding.coverImageUrl !== coverImageUrl) {
    const oldPath = path.join(__dirname, '../..', settings.branding.coverImageUrl.replace(/^\//, ''));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  settings.branding = { ...(settings.branding || {}), coverImageUrl };

  await query(
    'UPDATE hospitals SET settings = $1::jsonb, updated_at = NOW() WHERE id = $2',
    [JSON.stringify(settings), req.user.hospital_id]
  );

  res.json({ success: true, message: 'Cover photo uploaded', data: { coverImageUrl } });
});

exports.adminRemoveHospitalLogo = asyncHandler(async (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const existing = await query('SELECT logo_url FROM hospitals WHERE id = $1', [req.user.hospital_id]);

  if (existing.rows[0]?.logo_url) {
    const oldPath = path.join(__dirname, '../..', existing.rows[0].logo_url.replace(/^\//, ''));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  await query('UPDATE hospitals SET logo_url = NULL, updated_at = NOW() WHERE id = $1', [req.user.hospital_id]);

  res.json({ success: true, message: 'Logo removed' });
});

exports.adminRemoveHospitalCover = asyncHandler(async (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const { parseSettings, normalizeOptionalUrl } = require('../utils/hospitalBranding');

  const current = await query('SELECT settings FROM hospitals WHERE id = $1', [req.user.hospital_id]);
  const settings = parseSettings(current.rows[0]?.settings);
  settings.branding = { ...(settings.branding || {}) };

  const coverUrl = normalizeOptionalUrl(settings.branding.coverImageUrl);
  const aboutUrl = normalizeOptionalUrl(settings.branding.aboutImageUrl);

  if (coverUrl) {
    const oldPath = path.join(__dirname, '../..', coverUrl.replace(/^\//, ''));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  settings.branding.coverImageUrl = null;
  if (aboutUrl && aboutUrl === coverUrl) {
    settings.branding.aboutImageUrl = null;
  }

  await query(
    'UPDATE hospitals SET settings = $1::jsonb, updated_at = NOW() WHERE id = $2',
    [JSON.stringify(settings), req.user.hospital_id]
  );

  res.json({ success: true, message: 'Cover photo removed', data: { coverImageUrl: null } });
});

exports.adminUploadBrandingAsset = asyncHandler(async (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const { parseSettings } = require('../utils/hospitalBranding');

  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Image is required' });
  }

  const assetName = String(req.body.assetName || 'asset').replace(/[^a-z0-9_-]/gi, '') || 'asset';
  const imageUrl = `/uploads/hospitals/${req.user.hospital_id}/${req.file.filename}`;

  if (assetName === 'about-image') {
    const current = await query('SELECT settings FROM hospitals WHERE id = $1', [req.user.hospital_id]);
    const settings = parseSettings(current.rows[0]?.settings);
    if (settings.branding?.aboutImageUrl && settings.branding.aboutImageUrl !== imageUrl) {
      const oldPath = path.join(__dirname, '../..', settings.branding.aboutImageUrl.replace(/^\//, ''));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    settings.branding = { ...(settings.branding || {}), aboutImageUrl: imageUrl };
    await query(
      'UPDATE hospitals SET settings = $1::jsonb, updated_at = NOW() WHERE id = $2',
      [JSON.stringify(settings), req.user.hospital_id]
    );
  }

  res.json({ success: true, message: 'Image uploaded', data: { url: imageUrl, assetName } });
});

exports.adminRemoveAboutImage = asyncHandler(async (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const { parseSettings, normalizeOptionalUrl } = require('../utils/hospitalBranding');

  const current = await query('SELECT settings FROM hospitals WHERE id = $1', [req.user.hospital_id]);
  const settings = parseSettings(current.rows[0]?.settings);
  settings.branding = { ...(settings.branding || {}) };

  const aboutUrl = normalizeOptionalUrl(settings.branding.aboutImageUrl);
  if (aboutUrl) {
    const oldPath = path.join(__dirname, '../..', aboutUrl.replace(/^\//, ''));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    settings.branding.aboutImageUrl = null;
  }

  await query(
    'UPDATE hospitals SET settings = $1::jsonb, updated_at = NOW() WHERE id = $2',
    [JSON.stringify(settings), req.user.hospital_id]
  );

  res.json({ success: true, message: 'About image removed', data: { aboutImageUrl: null } });
});

exports.adminListDepartments = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT d.*,
            (SELECT COUNT(*) FROM doctors doc WHERE doc.department_id = d.id) as doctor_count
     FROM departments d
     WHERE d.hospital_id = $1
     ORDER BY d.name`,
    [req.user.hospital_id]
  );
  res.json({ success: true, data: result.rows });
});

exports.adminCreateDepartment = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: 'Department name is required' });
  }
  const result = await query(
    `INSERT INTO departments (hospital_id, name, description) VALUES ($1, $2, $3) RETURNING *`,
    [req.user.hospital_id, name.trim(), description?.trim() || null]
  );
  await writeAuditLog(req, 'create', 'department', result.rows[0].id, null, { name: name.trim() });
  res.status(201).json({ success: true, data: result.rows[0] });
});

exports.adminUpdateDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, description, isActive } = req.body;
  const existing = await query(
    'SELECT * FROM departments WHERE id = $1 AND hospital_id = $2',
    [id, req.user.hospital_id]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Department not found' });
  }
  const result = await query(
    `UPDATE departments SET
       name = COALESCE($1, name), description = COALESCE($2, description),
       is_active = COALESCE($3, is_active)
     WHERE id = $4 RETURNING *`,
    [name?.trim(), description?.trim(), isActive, id]
  );
  await writeAuditLog(req, 'update', 'department', id, existing.rows[0], result.rows[0]);
  res.json({ success: true, data: result.rows[0] });
});

exports.adminDeleteDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await query(
    'SELECT * FROM departments WHERE id = $1 AND hospital_id = $2',
    [id, req.user.hospital_id]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Department not found' });
  }
  const assigned = await query('SELECT COUNT(*) as count FROM doctors WHERE department_id = $1', [id]);
  if (parseInt(assigned.rows[0].count, 10) > 0) {
    await query('UPDATE departments SET is_active = false WHERE id = $1', [id]);
    await writeAuditLog(req, 'deactivate', 'department', id, existing.rows[0], { is_active: false });
    return res.json({ success: true, message: 'Department deactivated (doctors still assigned)' });
  }
  await query('DELETE FROM departments WHERE id = $1', [id]);
  await writeAuditLog(req, 'delete', 'department', id, existing.rows[0], null);
  res.json({ success: true, message: 'Department deleted' });
});

exports.adminListLoyaltyRules = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT lr.*, d.first_name as doctor_first, d.last_name as doctor_last
     FROM loyalty_rules lr
     JOIN doctors d ON d.id = lr.doctor_id
     WHERE lr.hospital_id = $1
     ORDER BY d.first_name, lr.visit_threshold`,
    [req.user.hospital_id]
  );
  res.json({ success: true, data: result.rows });
});

exports.adminCreateLoyaltyRule = asyncHandler(async (req, res) => {
  const { doctorId, visitThreshold, discountPercent } = req.body;
  if (!doctorId || !visitThreshold || discountPercent == null) {
    return res.status(400).json({ success: false, message: 'Doctor, visit threshold, and discount are required' });
  }
  const doctor = await query('SELECT id FROM doctors WHERE id = $1 AND hospital_id = $2', [doctorId, req.user.hospital_id]);
  if (doctor.rows.length === 0) {
    return res.status(400).json({ success: false, message: 'Doctor not found' });
  }
  const result = await query(
    `INSERT INTO loyalty_rules (hospital_id, doctor_id, visit_threshold, discount_percent)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [req.user.hospital_id, doctorId, visitThreshold, discountPercent]
  );
  await writeAuditLog(req, 'create', 'loyalty_rule', result.rows[0].id, null, result.rows[0]);
  res.status(201).json({ success: true, data: result.rows[0] });
});

exports.adminDeleteLoyaltyRule = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await query(
    'SELECT * FROM loyalty_rules WHERE id = $1 AND hospital_id = $2',
    [id, req.user.hospital_id]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Rule not found' });
  }
  await query('DELETE FROM loyalty_rules WHERE id = $1', [id]);
  await writeAuditLog(req, 'delete', 'loyalty_rule', id, existing.rows[0], null);
  res.json({ success: true, message: 'Loyalty rule deleted' });
});

exports.adminListAnnouncements = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT * FROM announcements WHERE hospital_id = $1 ORDER BY created_at DESC`,
    [req.user.hospital_id]
  );
  res.json({ success: true, data: result.rows });
});

exports.adminCreateAnnouncement = asyncHandler(async (req, res) => {
  const { title, content, targetRoles, isActive, startsAt, endsAt } = req.body;
  if (!title?.trim() || !content?.trim()) {
    return res.status(400).json({ success: false, message: 'Title and content are required' });
  }
  const result = await query(
    `INSERT INTO announcements (hospital_id, title, content, target_roles, is_active, starts_at, ends_at, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      req.user.hospital_id, title.trim(), content.trim(),
      targetRoles || ['patient', 'doctor', 'receptionist'],
      isActive !== false, startsAt || null, endsAt || null, req.user.id,
    ]
  );
  await writeAuditLog(req, 'create', 'announcement', result.rows[0].id, null, { title: title.trim() });
  res.status(201).json({ success: true, data: result.rows[0] });
});

exports.adminUpdateAnnouncement = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, content, targetRoles, isActive, startsAt, endsAt } = req.body;
  const existing = await query(
    'SELECT * FROM announcements WHERE id = $1 AND hospital_id = $2',
    [id, req.user.hospital_id]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Announcement not found' });
  }
  const result = await query(
    `UPDATE announcements SET
       title = COALESCE($1, title), content = COALESCE($2, content),
       target_roles = COALESCE($3, target_roles), is_active = COALESCE($4, is_active),
       starts_at = COALESCE($5, starts_at), ends_at = COALESCE($6, ends_at)
     WHERE id = $7 RETURNING *`,
    [title?.trim(), content?.trim(), targetRoles, isActive, startsAt, endsAt, id]
  );
  await writeAuditLog(req, 'update', 'announcement', id, existing.rows[0], result.rows[0]);
  res.json({ success: true, data: result.rows[0] });
});

exports.adminDeleteAnnouncement = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await query(
    'SELECT * FROM announcements WHERE id = $1 AND hospital_id = $2',
    [id, req.user.hospital_id]
  );
  if (existing.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Announcement not found' });
  }
  await query('DELETE FROM announcements WHERE id = $1', [id]);
  await writeAuditLog(req, 'delete', 'announcement', id, existing.rows[0], null);
  res.json({ success: true, message: 'Announcement deleted' });
});

exports.adminListAuditLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  const result = await query(
    `SELECT al.*, u.email as user_email
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.hospital_id = $1
     ORDER BY al.created_at DESC
     LIMIT $2`,
    [req.user.hospital_id, limit]
  );
  res.json({ success: true, data: result.rows });
});

exports.globalSearch = asyncHandler(async (req, res) => {
  const { q } = req.query;
  const search = `%${q}%`;
  const hospitalId = req.user.hospital_id;

  const [doctors, patients, appointments] = await Promise.all([
    query(`SELECT id, first_name, last_name, 'doctor' as type FROM doctors WHERE hospital_id = $1 AND (first_name ILIKE $2 OR last_name ILIKE $2) LIMIT 5`, [hospitalId, search]),
    query(`SELECT id, first_name, last_name, 'patient' as type FROM patients WHERE hospital_id = $1 AND (first_name ILIKE $2 OR last_name ILIKE $2) LIMIT 5`, [hospitalId, search]),
    query(`SELECT a.id, a.appointment_date, a.status, 'appointment' as type, p.first_name, p.last_name
           FROM appointments a JOIN patients p ON p.id = a.patient_id
           WHERE a.hospital_id = $1 AND (p.first_name ILIKE $2 OR p.last_name ILIKE $2) LIMIT 5`, [hospitalId, search]),
  ]);

  res.json({
    success: true,
    data: [...doctors.rows, ...patients.rows, ...appointments.rows],
  });
});

exports.updatePatientProfile = asyncHandler(async (req, res) => {
  const fields = req.body;
  const allowed = ['first_name', 'last_name', 'age', 'gender', 'phone', 'address', 'blood_group', 'medical_history', 'allergies'];
  const sets = [];
  const values = [];
  let i = 1;

  for (const key of allowed) {
    const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    if (fields[camelKey] !== undefined || fields[key] !== undefined) {
      sets.push(`${key} = $${i++}`);
      values.push(fields[camelKey] ?? fields[key]);
    }
  }

  if (sets.length === 0) return res.status(400).json({ success: false, message: 'No fields to update' });

  values.push(req.user.patient_id);
  await query(`UPDATE patients SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${i}`, values);
  const updated = await query('SELECT * FROM patients WHERE id = $1', [req.user.patient_id]);
  res.json({ success: true, data: updated.rows[0] });
});

exports.updateDoctorProfile = asyncHandler(async (req, res) => {
  const fields = req.body;
  const allowed = ['bio', 'qualification', 'phone'];
  const sets = [];
  const values = [];
  let i = 1;

  for (const key of allowed) {
    const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    if (fields[camelKey] !== undefined || fields[key] !== undefined) {
      sets.push(`${key} = $${i++}`);
      values.push(fields[camelKey] ?? fields[key]);
    }
  }

  if (sets.length === 0) {
    return res.status(400).json({ success: false, message: 'No fields to update' });
  }

  values.push(req.user.doctor_id);
  await query(`UPDATE doctors SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${i}`, values);
  const updated = await query(
    `SELECT d.*, s.name as specialization_name, dept.name as department_name
     FROM doctors d
     LEFT JOIN specializations s ON s.id = d.specialization_id
     LEFT JOIN departments dept ON dept.id = d.department_id
     WHERE d.id = $1`,
    [req.user.doctor_id]
  );
  res.json({ success: true, data: updated.rows[0] });
});

exports.uploadDoctorSignature = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Signature image is required' });
  }

  const signatureUrl = `/uploads/signatures/${req.file.filename}`;
  const existing = await query('SELECT signature_url FROM doctors WHERE id = $1', [req.user.doctor_id]);

  if (existing.rows[0]?.signature_url && existing.rows[0].signature_url !== signatureUrl) {
    const oldPath = path.join(__dirname, '../..', existing.rows[0].signature_url.replace(/^\//, ''));
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  await query(
    'UPDATE doctors SET signature_url = $1, updated_at = NOW() WHERE id = $2',
    [signatureUrl, req.user.doctor_id]
  );

  res.json({ success: true, data: { signatureUrl } });
});

exports.getDoctorSignature = asyncHandler(async (req, res) => {
  const result = await query('SELECT signature_url FROM doctors WHERE id = $1', [req.user.doctor_id]);
  const signatureUrl = result.rows[0]?.signature_url;

  if (!signatureUrl) {
    return res.status(404).json({ success: false, message: 'No signature uploaded' });
  }

  const filePath = path.join(__dirname, '../..', signatureUrl.replace(/^\//, ''));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: 'Signature file not found' });
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  };

  res.setHeader('Content-Type', mimeTypes[ext] || 'image/png');
  res.setHeader('Cache-Control', 'no-cache');
  fs.createReadStream(filePath).pipe(res);
});

exports.deleteDoctorSignature = asyncHandler(async (req, res) => {
  const result = await query('SELECT signature_url FROM doctors WHERE id = $1', [req.user.doctor_id]);
  const signatureUrl = result.rows[0]?.signature_url;

  if (signatureUrl) {
    const filePath = path.join(__dirname, '../..', signatureUrl.replace(/^\//, ''));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  await query(
    'UPDATE doctors SET signature_url = NULL, updated_at = NOW() WHERE id = $1',
    [req.user.doctor_id]
  );

  res.json({ success: true, message: 'Signature removed' });
});

exports.getSpecializations = asyncHandler(async (req, res) => {
  const staffRoles = ['doctor', 'receptionist', 'admin', 'hospital_admin', 'super_admin'];
  const showAll = req.user && staffRoles.includes(req.user.role);

  if (showAll) {
    const result = await query('SELECT * FROM specializations ORDER BY name');
    return res.json({ success: true, data: result.rows });
  }

  const hospitalId = resolveHospitalId(req);
  const params = [];
  let where = 'WHERE d.is_available = true AND d.specialization_id IS NOT NULL';

  if (hospitalId) {
    params.push(hospitalId);
    where += ` AND d.hospital_id = $${params.length}`;
  }

  const result = await query(
    `SELECT DISTINCT s.id, s.name, s.description, s.icon
     FROM specializations s
     INNER JOIN doctors d ON d.specialization_id = s.id
     ${where}
     ORDER BY s.name`,
    params
  );

  res.json({ success: true, data: result.rows });
});

exports.getNotifications = asyncHandler(async (req, res) => {
  const data = await NotificationService.getUserNotifications(req.user.id, req.query);
  res.json({ success: true, ...data });
});

exports.markAllNotificationsRead = asyncHandler(async (req, res) => {
  await query('UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false', [req.user.id]);
  res.json({ success: true });
});

exports.markNotificationRead = asyncHandler(async (req, res) => {
  await query('UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  res.json({ success: true });
});

exports.getCalendar = asyncHandler(async (req, res) => {
  const { startDate, endDate, doctorId } = req.query;
  if (!startDate || !endDate) {
    return res.status(400).json({ success: false, message: 'startDate and endDate are required' });
  }

  let where = 'WHERE a.appointment_date BETWEEN $1 AND $2';
  const params = [startDate, endDate];

  if (req.user.role === 'doctor') {
    params.push(req.user.doctor_id);
    where += ` AND a.doctor_id = $${params.length}`;
  } else if (req.user.role === 'patient') {
    params.push(req.user.patient_id);
    where += ` AND a.patient_id = $${params.length}`;
  } else if (req.user.role === 'receptionist') {
    const assignedDoctorId = req.user.assigned_doctor_id || await getReceptionistDoctorId(req.user.id);
    params.push(assignedDoctorId);
    where += ` AND a.doctor_id = $${params.length}`;
  } else if (req.user.hospital_id) {
    params.push(req.user.hospital_id);
    where += ` AND a.hospital_id = $${params.length}`;
    if (doctorId) {
      params.push(doctorId);
      where += ` AND a.doctor_id = $${params.length}`;
    }
  } else {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  const result = await query(
    `SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.queue_number,
            d.first_name as doctor_first, d.last_name as doctor_last,
            p.first_name as patient_first, p.last_name as patient_last
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     JOIN patients p ON p.id = a.patient_id
     ${where} ORDER BY a.appointment_date, a.appointment_time`,
    params
  );
  res.json({ success: true, data: result.rows });
});

exports.submitReview = asyncHandler(async (req, res) => {
  const { doctorId, appointmentId, rating, comment } = req.body;

  if (!appointmentId || !doctorId || !rating) {
    return res.status(400).json({ success: false, message: 'Appointment, doctor, and rating are required' });
  }
  if (rating < 1 || rating > 5) {
    return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
  }

  const appt = await query(
    `SELECT id, patient_id, doctor_id, status FROM appointments
     WHERE id = $1 AND patient_id = $2 AND doctor_id = $3`,
    [appointmentId, req.user.patient_id, doctorId]
  );
  if (appt.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Appointment not found' });
  }
  if (appt.rows[0].status !== 'completed') {
    return res.status(400).json({ success: false, message: 'You can only review completed appointments' });
  }

  await query(
    `INSERT INTO reviews (patient_id, doctor_id, appointment_id, rating, comment)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT (patient_id, appointment_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
    [req.user.patient_id, doctorId, appointmentId, rating, comment]
  );

  const avg = await query(
    `SELECT AVG(rating)::numeric(3,2) as avg_rating, COUNT(*) as total FROM reviews WHERE doctor_id = $1`,
    [doctorId]
  );
  await query(
    `UPDATE doctors SET rating = $1, total_reviews = $2 WHERE id = $3`,
    [avg.rows[0].avg_rating, avg.rows[0].total, doctorId]
  );

  res.json({ success: true, message: 'Review submitted' });
});

function formatReviewerDisplayName(firstName, lastName) {
  const first = String(firstName || '').trim();
  const last = String(lastName || '').trim();
  if (!first && !last) return 'Verified Patient';
  if (!last) return first;
  return `${first} ${last.charAt(0).toUpperCase()}.`;
}

function formatReviewAsTestimonial(row) {
  const doctorName = `Dr. ${row.doctor_first} ${row.doctor_last}`.trim();
  const comment = String(row.comment || '').trim();
  return {
    reviewId: row.id,
    name: formatReviewerDisplayName(row.first_name, row.last_name),
    text: comment || `Rated ${row.rating}/5 stars for consultation with ${doctorName}.`,
    rating: row.rating,
    source: 'patient',
  };
}

exports.getPublicReviews = asyncHandler(async (req, res) => {
  const hospital = await query(
    'SELECT id, name FROM hospitals WHERE slug = $1 AND is_active = true',
    [req.params.slug]
  );
  if (hospital.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }

  const result = await query(
    `SELECT r.id, r.rating, r.comment, r.created_at,
            p.first_name, p.last_name,
            d.first_name as doctor_first, d.last_name as doctor_last
     FROM reviews r
     JOIN patients p ON p.id = r.patient_id
     JOIN doctors d ON d.id = r.doctor_id
     WHERE d.hospital_id = $1
     ORDER BY r.created_at DESC
     LIMIT 12`,
    [hospital.rows[0].id]
  );

  const data = result.rows.map(formatReviewAsTestimonial);
  res.json({ success: true, data });
});

exports.getHospitals = asyncHandler(async (req, res) => {
  const result = await query('SELECT id, name, slug, address, phone FROM hospitals WHERE is_active = true ORDER BY name');
  res.json({ success: true, data: result.rows });
});

exports.getHospitalBySlug = asyncHandler(async (req, res) => {
  const { getPublicHospitalPayload } = require('../utils/hospitalBranding');
  const result = await query(
    'SELECT id, name, slug, address, phone, email, logo_url, settings FROM hospitals WHERE slug = $1 AND is_active = true',
    [req.params.slug]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }
  res.json({ success: true, data: getPublicHospitalPayload(result.rows[0]) });
});

exports.getPublicAnnouncements = asyncHandler(async (req, res) => {
  const hospital = await query(
    'SELECT id FROM hospitals WHERE slug = $1 AND is_active = true',
    [req.params.slug]
  );
  if (hospital.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }

  const result = await query(
    `SELECT id, title, content, created_at
     FROM announcements
     WHERE hospital_id = $1 AND is_active = true
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
       AND 'patient' = ANY(target_roles)
     ORDER BY created_at DESC
     LIMIT 5`,
    [hospital.rows[0].id]
  );

  res.json({ success: true, data: result.rows });
});

const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

exports.getPlatformDashboard = asyncHandler(async (req, res) => {
  const stats = await query(
    `SELECT
      (SELECT COUNT(*) FROM hospitals WHERE is_active = true) as total_hospitals,
      (SELECT COUNT(*) FROM users WHERE role = 'hospital_admin') as total_hospital_admins,
      (SELECT COUNT(*) FROM doctors) as total_doctors,
      (SELECT COUNT(*) FROM patients) as total_patients`
  );
  res.json({ success: true, data: stats.rows[0] });
});

exports.platformListHospitals = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT hospitals.*,
      COALESCE(doc_counts.cnt, 0) as doctor_count,
      COALESCE(pat_counts.cnt, 0) as patient_count
     FROM hospitals
     LEFT JOIN (
       SELECT hospital_id, COUNT(*)::int as cnt FROM doctors GROUP BY hospital_id
     ) doc_counts ON doc_counts.hospital_id = hospitals.id
     LEFT JOIN (
       SELECT hospital_id, COUNT(*)::int as cnt FROM patients GROUP BY hospital_id
     ) pat_counts ON pat_counts.hospital_id = hospitals.id
     ORDER BY hospitals.created_at DESC`
  );
  res.json({ success: true, data: result.rows });
});

exports.platformCreateHospital = asyncHandler(async (req, res) => {
  const { name, address, phone, email } = req.body;
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: 'Hospital name is required' });
  }
  let slug = slugify(name.trim());
  const existing = await query('SELECT id FROM hospitals WHERE slug = $1', [slug]);
  if (existing.rows.length > 0) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const deptSpecs = await query('SELECT id FROM specializations LIMIT 1');
  const result = await query(
    `INSERT INTO hospitals (name, slug, address, phone, email)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [name.trim(), slug, address?.trim() || null, phone?.trim() || null, email?.trim() || null]
  );
  const hospital = result.rows[0];

  await query(
    `INSERT INTO departments (hospital_id, name, description) VALUES ($1, 'General Medicine', 'Primary healthcare department')`,
    [hospital.id]
  );

  res.status(201).json({ success: true, data: hospital });
});

exports.platformListHospitalAdmins = asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT a.id, a.first_name, a.last_name, a.phone, u.email, u.is_active, u.created_at,
            h.id as hospital_id, h.name as hospital_name, h.slug as hospital_slug
     FROM admins a
     JOIN users u ON u.id = a.user_id
     JOIN hospitals h ON h.id = u.hospital_id
     WHERE u.role = 'hospital_admin'
     ORDER BY u.created_at DESC`
  );
  res.json({ success: true, data: result.rows });
});

exports.platformCreateHospitalAdmin = asyncHandler(async (req, res) => {
  const bcrypt = require('bcryptjs');
  const { hospitalId, email, password, firstName, lastName, phone } = req.body;

  if (!hospitalId || !email?.trim() || !password || !firstName?.trim() || !lastName?.trim()) {
    return res.status(400).json({ success: false, message: 'Hospital, email, password, first name, and last name are required' });
  }

  const hospital = await query('SELECT id, name FROM hospitals WHERE id = $1', [hospitalId]);
  if (hospital.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await query(
    'SELECT id FROM users WHERE email = $1 AND hospital_id = $2',
    [normalizedEmail, hospitalId]
  );
  if (existing.rows.length > 0) {
    return res.status(409).json({ success: false, message: 'Email already registered for this hospital' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userResult = await query(
    `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
     VALUES ($1, $2, $3, 'hospital_admin', true) RETURNING id, email`,
    [hospitalId, normalizedEmail, passwordHash]
  );

  const adminResult = await query(
    `INSERT INTO admins (user_id, first_name, last_name, phone, created_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [userResult.rows[0].id, firstName.trim(), lastName.trim(), phone?.trim() || null, req.user.id]
  );

  res.status(201).json({
    success: true,
    data: {
      ...adminResult.rows[0],
      email: userResult.rows[0].email,
      hospital_name: hospital.rows[0].name,
      loginId: normalizedEmail,
    },
  });
});

exports.doctorListReceptionists = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctor_id;
  const { q, page = 1, limit = 15 } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;
  const params = [doctorId];
  let searchClause = '';
  if (q?.trim()) {
    params.push(`%${q.trim()}%`);
    searchClause = ` AND (r.first_name ILIKE $2 OR r.last_name ILIKE $2 OR u.email ILIKE $2 OR r.phone ILIKE $2)`;
  }

  const countResult = await query(
    `SELECT COUNT(*)::int AS count
     FROM receptionists r
     JOIN users u ON u.id = r.user_id
     WHERE r.doctor_id = $1${searchClause}`,
    params
  );
  const total = countResult.rows[0]?.count || 0;

  params.push(limitNum, offset);
  const result = await query(
    `SELECT r.id, r.first_name, r.last_name, r.phone, u.email, u.is_active
     FROM receptionists r
     JOIN users u ON u.id = r.user_id
     WHERE r.doctor_id = $1${searchClause}
     ORDER BY r.first_name, r.last_name
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 0,
    },
  });
});

exports.doctorCreateReceptionist = asyncHandler(async (req, res) => {
  const bcrypt = require('bcryptjs');
  const hospitalId = req.user.hospital_id;
  const doctorId = req.user.doctor_id;
  const { email, password, firstName, lastName, phone } = req.body;

  if (!email?.trim() || !password || !firstName?.trim() || !lastName?.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Email, password, first name, and last name are required',
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await query(
    'SELECT id FROM users WHERE email = $1 AND hospital_id = $2',
    [normalizedEmail, hospitalId]
  );
  if (existing.rows.length > 0) {
    return res.status(409).json({ success: false, message: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userResult = await query(
    `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
     VALUES ($1, $2, $3, 'receptionist', true) RETURNING id, email`,
    [hospitalId, normalizedEmail, passwordHash]
  );

  const recResult = await query(
    `INSERT INTO receptionists (user_id, hospital_id, doctor_id, first_name, last_name, phone)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [userResult.rows[0].id, hospitalId, doctorId, firstName.trim(), lastName.trim(), phone?.trim() || null]
  );

  res.status(201).json({
    success: true,
    data: {
      ...recResult.rows[0],
      email: userResult.rows[0].email,
      loginId: normalizedEmail,
    },
  });
});

exports.doctorDeactivateReceptionist = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctor_id;
  const { id } = req.params;

  const rec = await query(
    `SELECT r.id, r.user_id, u.is_active
     FROM receptionists r
     JOIN users u ON u.id = r.user_id
     WHERE r.id = $1 AND r.doctor_id = $2`,
    [id, doctorId]
  );
  if (rec.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Receptionist not found' });
  }
  if (!rec.rows[0].is_active) {
    return res.status(400).json({ success: false, message: 'Receptionist is already inactive' });
  }

  await query('UPDATE users SET is_active = false WHERE id = $1', [rec.rows[0].user_id]);

  res.json({ success: true, message: 'Receptionist deactivated successfully' });
});

exports.doctorActivateReceptionist = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctor_id;
  const { id } = req.params;

  const rec = await query(
    `SELECT r.id, r.user_id, u.is_active
     FROM receptionists r
     JOIN users u ON u.id = r.user_id
     WHERE r.id = $1 AND r.doctor_id = $2`,
    [id, doctorId]
  );
  if (rec.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Receptionist not found' });
  }
  if (rec.rows[0].is_active) {
    return res.status(400).json({ success: false, message: 'Receptionist is already active' });
  }

  await query('UPDATE users SET is_active = true WHERE id = $1', [rec.rows[0].user_id]);

  res.json({ success: true, message: 'Receptionist activated successfully' });
});

exports.doctorDeleteReceptionist = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctor_id;
  const { id } = req.params;

  const rec = await query(
    `SELECT r.id, r.user_id FROM receptionists r
     WHERE r.id = $1 AND r.doctor_id = $2`,
    [id, doctorId]
  );
  if (rec.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Receptionist not found' });
  }

  await query('DELETE FROM users WHERE id = $1', [rec.rows[0].user_id]);

  res.json({ success: true, message: 'Receptionist permanently deleted' });
});
