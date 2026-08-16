const { query } = require('../config/db');

function formatDatePart(appointmentDate) {
  if (!appointmentDate) return getLocalDateStr();
  if (typeof appointmentDate === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) return appointmentDate;
    const match = appointmentDate.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  if (appointmentDate instanceof Date) {
    if (Number.isNaN(appointmentDate.getTime())) return getLocalDateStr();
    const isUtcMidnight = appointmentDate.getUTCHours() === 0
      && appointmentDate.getUTCMinutes() === 0
      && appointmentDate.getUTCSeconds() === 0
      && appointmentDate.getUTCMilliseconds() === 0;
    if (isUtcMidnight) {
      return `${appointmentDate.getUTCFullYear()}-${String(appointmentDate.getUTCMonth() + 1).padStart(2, '0')}-${String(appointmentDate.getUTCDate()).padStart(2, '0')}`;
    }
    return `${appointmentDate.getFullYear()}-${String(appointmentDate.getMonth() + 1).padStart(2, '0')}-${String(appointmentDate.getDate()).padStart(2, '0')}`;
  }
  const str = String(appointmentDate);
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return getLocalDateStr();
  return formatDatePart(parsed);
}

function parseAppointmentDateTime(appointmentDate, appointmentTime) {
  const datePart = formatDatePart(appointmentDate);
  const [y, m, d] = datePart.split('-').map(Number);
  const timeStr = String(appointmentTime).substring(0, 8);
  const [hh, mm, ss = 0] = timeStr.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm, Number(ss) || 0, 0);
  if (Number.isNaN(dt.getTime())) {
    throw new Error(`Invalid appointment datetime: ${datePart} ${timeStr}`);
  }
  return dt;
}

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeTimeValue(time) {
  return String(time).substring(0, 5);
}

function isPastDate(appointmentDate) {
  return formatDatePart(appointmentDate) < getLocalDateStr();
}

function isPastSlot(appointmentDate, appointmentTime) {
  return parseAppointmentDateTime(appointmentDate, appointmentTime).getTime() <= Date.now();
}

function minutesUntil(date) {
  return Math.max(0, Math.round((date.getTime() - Date.now()) / 60000));
}

function computeQueueEstimate({ appointmentDate, appointmentTime, patientsAhead, avgMin }) {
  const slotTime = parseAppointmentDateTime(appointmentDate, appointmentTime);
  const untilSlot = minutesUntil(slotTime);

  if (patientsAhead <= 0) {
    return {
      estimatedWaitMinutes: untilSlot,
      expectedTime: slotTime.toISOString(),
    };
  }

  const queueWait = patientsAhead * avgMin;
  const estimatedWaitMinutes = Math.max(queueWait, untilSlot);
  return {
    estimatedWaitMinutes,
    expectedTime: new Date(Date.now() + estimatedWaitMinutes * 60000).toISOString(),
  };
}

const REACH_BUFFER_MINUTES = 5;
const TIMING_THRESHOLD_MINUTES = 5;

/** Appointments participating in queue ordering (includes transient rescheduled state) */
const QUEUE_ORDER_STATUSES = "('confirmed', 'waiting', 'scheduled', 'rescheduled')";
const QUEUE_AHEAD_STATUSES = "('confirmed', 'waiting', 'scheduled', 'rescheduled', 'in_progress')";

function computeVisitTiming({
  appointmentDate,
  appointmentTime,
  patientsAhead,
  avgMin,
  expectedTime,
  isPaused,
}) {
  const slotTime = parseAppointmentDateTime(appointmentDate, appointmentTime);
  const expected = new Date(expectedTime);
  let slotDeltaMinutes = Math.round((expected.getTime() - slotTime.getTime()) / 60000);
  if (Math.abs(slotDeltaMinutes) > 12 * 60) {
    slotDeltaMinutes = Math.max(0, patientsAhead * avgMin);
  }
  const queueOnlyWait = patientsAhead * avgMin;
  const queueOnlyExpected = new Date(Date.now() + queueOnlyWait * 60000);
  const queueDeltaMinutes = Math.round((queueOnlyExpected.getTime() - slotTime.getTime()) / 60000);

  let visitTiming = 'on_time';
  let timingMessage = 'On schedule. Reach by your booked appointment time.';

  if (isPaused) {
    visitTiming = 'paused';
    timingMessage = 'Queue is paused. Plan to reach by your booked slot until the doctor resumes.';
  } else if (slotDeltaMinutes > TIMING_THRESHOLD_MINUTES) {
    visitTiming = 'delayed';
    timingMessage = `About ${slotDeltaMinutes} min late because of ${patientsAhead} patient${patientsAhead === 1 ? '' : 's'} ahead in the queue.`;
  } else if (queueDeltaMinutes < -TIMING_THRESHOLD_MINUTES && patientsAhead > 0) {
    visitTiming = 'early';
    timingMessage = `Queue is moving faster. You may be seen ~${Math.abs(queueDeltaMinutes)} min earlier than your booked slot.`;
  } else if (patientsAhead === 0) {
    timingMessage = 'No patients ahead. Reach by your booked appointment time.';
  }

  const reachBase = visitTiming === 'delayed'
    ? expected
    : visitTiming === 'early'
      ? queueOnlyExpected
      : slotTime;
  const recommendedReachTime = new Date(
    reachBase.getTime() - REACH_BUFFER_MINUTES * 60000
  ).toISOString();

  return {
    scheduledSlotTime: slotTime.toISOString(),
    slotDeltaMinutes,
    queueDeltaMinutes,
    visitTiming,
    timingMessage,
    recommendedReachTime,
    reachBufferMinutes: REACH_BUFFER_MINUTES,
  };
}

function addMinutesToAppointment(appointmentDate, appointmentTime, minutes) {
  const dt = parseAppointmentDateTime(appointmentDate, appointmentTime);
  dt.setMinutes(dt.getMinutes() + Number(minutes || 0));
  return dt.toISOString();
}

class QueueService {
  static async getOrCreateSession(doctorId, sessionDate) {
    const datePart = formatDatePart(sessionDate);
    let result = await query(
      `SELECT qs.*, d.avg_consultation_minutes as doctor_avg
       FROM queue_sessions qs
       JOIN doctors d ON d.id = qs.doctor_id
       WHERE qs.doctor_id = $1 AND qs.session_date = $2`,
      [doctorId, datePart]
    );

    if (result.rows.length === 0) {
      const doctor = await query('SELECT avg_consultation_minutes FROM doctors WHERE id = $1', [doctorId]);
      const avgMin = doctor.rows[0]?.avg_consultation_minutes || 12;
      result = await query(
        `INSERT INTO queue_sessions (doctor_id, session_date, avg_consultation_minutes)
         VALUES ($1, $2, $3) RETURNING *, $3 as doctor_avg`,
        [doctorId, datePart, avgMin]
      );
    }
    return result.rows[0];
  }

  static async countPatientsAheadBySlot(doctorId, sessionDate, appointmentId, appointmentTime, createdAt) {
    const datePart = formatDatePart(sessionDate);
    const result = await query(
      `SELECT COUNT(*)::int AS count
       FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2
         AND id != $3
         AND status IN ${QUEUE_AHEAD_STATUSES}
         AND (
           appointment_time < $4::time
           OR (appointment_time = $4::time AND created_at < $5)
         )`,
      [doctorId, datePart, appointmentId, appointmentTime, createdAt]
    );
    return result.rows[0]?.count || 0;
  }

  static async reorderQueueBySlot(doctorId, sessionDate) {
    const datePart = formatDatePart(sessionDate);
    const session = await this.getOrCreateSession(doctorId, datePart);
    const currentServing = session.current_serving || 0;

    const waiting = await query(
      `SELECT id, queue_number
       FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2
         AND status IN ${QUEUE_ORDER_STATUSES}
       ORDER BY CASE WHEN type = 'emergency' THEN 0 ELSE 1 END,
                appointment_time ASC, created_at ASC`,
      [doctorId, datePart]
    );

    let nextNum = currentServing + 1;
    for (const appt of waiting.rows) {
      if (appt.queue_number !== nextNum) {
        await query(
          `UPDATE appointments SET queue_number = $1, updated_at = NOW() WHERE id = $2`,
          [nextNum, appt.id]
        );
      }
      nextNum += 1;
    }

    await this.recalculateETAs(doctorId, datePart);
  }

  static async assignQueueNumber(appointmentId, doctorId, appointmentDate) {
    const datePart = formatDatePart(appointmentDate);
    const session = await this.getOrCreateSession(doctorId, datePart);

    await this.reorderQueueBySlot(doctorId, datePart);

    const appt = await query(
      `SELECT queue_number, appointment_time, created_at FROM appointments WHERE id = $1`,
      [appointmentId]
    );
    if (appt.rows.length === 0) {
      throw Object.assign(new Error('Appointment not found'), { status: 404 });
    }

    const { queue_number: queueNumber, appointment_time: baseTime, created_at: createdAt } = appt.rows[0];
    const avgMin = session.avg_consultation_minutes || 12;
    const patientsAhead = await this.countPatientsAheadBySlot(
      doctorId, datePart, appointmentId, baseTime, createdAt
    );
    const { estimatedWaitMinutes, expectedTime } = computeQueueEstimate({
      appointmentDate: datePart,
      appointmentTime: baseTime,
      patientsAhead,
      avgMin,
    });

    await query(
      `UPDATE appointments SET estimated_time = $1, status = 'confirmed', updated_at = NOW()
       WHERE id = $2`,
      [expectedTime, appointmentId]
    );

    return { queueNumber, estimatedWaitMinutes, expectedTime, patientsAhead };
  }

  static async assignEmergencyQueueNumber(appointmentId, doctorId, appointmentDate) {
    const datePart = formatDatePart(appointmentDate);
    const session = await this.getOrCreateSession(doctorId, datePart);

    await this.reorderQueueBySlot(doctorId, datePart);

    const appt = await query(
      `SELECT queue_number FROM appointments WHERE id = $1`,
      [appointmentId]
    );
    if (appt.rows.length === 0) {
      throw Object.assign(new Error('Appointment not found'), { status: 404 });
    }

    const queueNumber = appt.rows[0].queue_number;
    const currentServing = session.current_serving || 0;
    const avgMin = session.avg_consultation_minutes || 12;
    const patientsAhead = Math.max(0, (queueNumber || 0) - currentServing - 1);
    const estimatedWaitMinutes = patientsAhead * avgMin;
    const expectedTime = new Date(Date.now() + estimatedWaitMinutes * 60000).toISOString();

    await query(
      `UPDATE appointments SET estimated_time = $1, status = 'confirmed', updated_at = NOW()
       WHERE id = $2`,
      [expectedTime, appointmentId]
    );

    await this.recalculateETAs(doctorId, datePart);

    return {
      queueNumber,
      estimatedWaitMinutes,
      expectedTime,
      patientsAhead,
      isEmergency: true,
    };
  }

  static async recalculateETAs(doctorId, sessionDate) {
    const datePart = formatDatePart(sessionDate);
    const session = await this.getOrCreateSession(doctorId, datePart);
    const avgMin = session.avg_consultation_minutes || 12;

    const waiting = await query(
      `SELECT id, appointment_time, created_at
       FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2
         AND status IN ${QUEUE_ORDER_STATUSES}
       ORDER BY CASE WHEN type = 'emergency' THEN 0 ELSE 1 END,
                appointment_time ASC, created_at ASC`,
      [doctorId, datePart]
    );

    const updates = [];
    for (const appt of waiting.rows) {
      const patientsAhead = await this.countPatientsAheadBySlot(
        doctorId, datePart, appt.id, appt.appointment_time, appt.created_at
      );
      const { expectedTime, estimatedWaitMinutes } = computeQueueEstimate({
        appointmentDate: datePart,
        appointmentTime: appt.appointment_time,
        patientsAhead,
        avgMin,
      });
      await query(
        `UPDATE appointments SET estimated_time = $1, updated_at = NOW()
         WHERE id = $2`,
        [expectedTime, appt.id]
      );
      updates.push({ appointmentId: appt.id, waitMinutes: estimatedWaitMinutes });
    }
    return updates;
  }

  static async callNext(doctorId, sessionDate) {
    const datePart = formatDatePart(sessionDate);
    const session = await this.getOrCreateSession(doctorId, datePart);
    const isPaused = session.is_paused === true || session.is_paused === 1;

    if (isPaused) {
      throw Object.assign(new Error('Queue is paused. Resume the queue before calling the next patient.'), { status: 409 });
    }

    const nextNum = (session.current_serving || 0) + 1;

    const nextAppt = await query(
      `SELECT id, patient_id, queue_number FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2 AND queue_number = $3
         AND status IN ${QUEUE_ORDER_STATUSES}`,
      [doctorId, datePart, nextNum]
    );

    if (nextAppt.rows.length === 0) {
      return { currentServing: session.current_serving || 0, appointment: null };
    }

    await query(
      `UPDATE queue_sessions SET current_serving = $1, updated_at = NOW()
       WHERE doctor_id = $2 AND session_date = $3`,
      [nextNum, doctorId, datePart]
    );

    await query(
      `UPDATE appointments SET status = 'in_progress', actual_start_time = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [nextAppt.rows[0].id]
    );

    await this.recalculateETAs(doctorId, datePart);
    return { currentServing: nextNum, appointment: nextAppt.rows[0] || null };
  }

  static async completePatient(doctorId, sessionDate, appointmentId) {
    const datePart = formatDatePart(sessionDate);
    const appt = await query(
      `SELECT * FROM appointments WHERE id = $1 AND doctor_id = $2`,
      [appointmentId, doctorId]
    );
    if (appt.rows.length === 0) throw Object.assign(new Error('Appointment not found'), { status: 404 });

    const status = appt.rows[0].status;
    const allowed = ['in_progress', 'confirmed', 'waiting', 'scheduled'];
    if (!allowed.includes(status)) {
      const messages = {
        completed: 'This appointment is already completed',
        cancelled: 'This appointment was cancelled',
        skipped: 'This patient was skipped — call the next patient instead',
        no_show: 'This appointment is marked as no-show',
        rescheduled: 'This appointment was rescheduled',
      };
      throw Object.assign(
        new Error(messages[status] || 'Appointment cannot be completed in its current status'),
        { status: 400 }
      );
    }

    const startTime = appt.rows[0].actual_start_time || new Date();
    const endTime = new Date();
    const consultationMinutes = Math.round((endTime - new Date(startTime)) / 60000) || 1;

    await query(
      `UPDATE appointments SET status = 'completed', actual_end_time = NOW(),
         consultation_minutes = $1, queue_number = NULL, estimated_time = NULL, updated_at = NOW()
       WHERE id = $2`,
      [consultationMinutes, appointmentId]
    );

    const session = await this.getOrCreateSession(doctorId, datePart);
    const newAvg = Math.round((session.avg_consultation_minutes + consultationMinutes) / 2);
    await query(
      `UPDATE queue_sessions SET avg_consultation_minutes = $1, updated_at = NOW()
       WHERE doctor_id = $2 AND session_date = $3`,
      [newAvg, doctorId, datePart]
    );

    await query(
      `UPDATE patients SET visit_count = visit_count + 1, updated_at = NOW()
       WHERE id = $1`,
      [appt.rows[0].patient_id]
    );

    await query(
      `INSERT INTO visits (appointment_id, patient_id, doctor_id, visit_date)
       SELECT $1, $2, $3, $4
       WHERE NOT EXISTS (SELECT 1 FROM visits WHERE appointment_id = $1)`,
      [appointmentId, appt.rows[0].patient_id, doctorId, datePart]
    );

    await this.reorderQueueBySlot(doctorId, datePart);
    return { consultationMinutes, newAvg };
  }

  static async getPatientQueueStatus(patientId, appointmentDate) {
    const datePart = formatDatePart(appointmentDate);
    const result = await query(
      `SELECT a.*, d.first_name as doctor_first, d.last_name as doctor_last,
              d.avg_consultation_minutes, qs.current_serving, qs.is_paused,
              qs.avg_consultation_minutes as session_avg
       FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id
       LEFT JOIN queue_sessions qs ON qs.doctor_id = a.doctor_id AND qs.session_date = a.appointment_date
       WHERE a.patient_id = $1 AND a.appointment_date = $2
         AND a.status IN ${QUEUE_AHEAD_STATUSES}
       ORDER BY a.appointment_time LIMIT 1`,
      [patientId, datePart]
    );

    if (result.rows.length === 0) return null;

    const appt = result.rows[0];
    const currentServing = appt.current_serving || 0;
    const avgMin = appt.session_avg || appt.avg_consultation_minutes || 12;
    const patientsAhead = await this.countPatientsAheadBySlot(
      appt.doctor_id, datePart, appt.id, appt.appointment_time, appt.created_at
    );
    const estimate = computeQueueEstimate({
      appointmentDate: appt.appointment_date,
      appointmentTime: appt.appointment_time,
      patientsAhead,
      avgMin,
    });
    const expectedTime = appt.estimated_time
      ? new Date(appt.estimated_time).toISOString()
      : estimate.expectedTime;
    const estimatedWaitMinutes = appt.estimated_time
      ? Math.max(0, Math.round((new Date(appt.estimated_time).getTime() - Date.now()) / 60000))
      : estimate.estimatedWaitMinutes;
    const visitTiming = computeVisitTiming({
      appointmentDate: appt.appointment_date,
      appointmentTime: appt.appointment_time,
      patientsAhead,
      avgMin,
      expectedTime,
      isPaused: appt.is_paused === true || appt.is_paused === 1,
    });
    const totalQueue = await query(
      `SELECT COUNT(*) as total FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2
         AND status NOT IN ('cancelled', 'completed', 'skipped')`,
      [appt.doctor_id, datePart]
    );

    return {
      appointmentId: appt.id,
      doctorName: `Dr. ${appt.doctor_first} ${appt.doctor_last}`,
      doctorFirst: appt.doctor_first,
      doctorLast: appt.doctor_last,
      queueNumber: appt.queue_number,
      currentServing,
      patientsAhead,
      estimatedWaitMinutes,
      expectedTime,
      appointmentTime: appt.appointment_time,
      appointmentDate: formatDatePart(appt.appointment_date),
      isPaused: appt.is_paused,
      status: appt.status,
      totalInQueue: parseInt(totalQueue.rows[0].total, 10),
      progress: currentServing > 0 && appt.queue_number
        ? Math.min(100, Math.round((currentServing / appt.queue_number) * 100))
        : 0,
      ...visitTiming,
    };
  }

  static async getDoctorQueue(doctorId, sessionDate) {
    const datePart = formatDatePart(sessionDate);
    await this.getOrCreateSession(doctorId, datePart);

    const session = await query(
      `SELECT * FROM queue_sessions WHERE doctor_id = $1 AND session_date = $2`,
      [doctorId, datePart]
    );

    const queue = await query(
      `SELECT a.id, a.patient_id, a.queue_number, a.appointment_time, a.status, a.estimated_time,
              a.type, a.appointment_date, p.first_name, p.last_name, p.phone
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE a.doctor_id = $1 AND a.appointment_date = $2
         AND a.status NOT IN ('cancelled', 'completed', 'no_show', 'skipped')
       ORDER BY a.queue_number`,
      [doctorId, datePart]
    );

    const rows = queue.rows.map((row) => {
      const apptStart = new Date(`${formatDatePart(row.appointment_date)}T${String(row.appointment_time).substring(0, 8)}`);
      const waitingMinutes = Math.max(0, Math.round((Date.now() - apptStart.getTime()) / 60000));
      return { ...row, waiting_minutes: waitingMinutes };
    });

    return { session: session.rows[0], queue: rows };
  }
}

module.exports = QueueService;
module.exports.parseAppointmentDateTime = parseAppointmentDateTime;
module.exports.getLocalDateStr = getLocalDateStr;
module.exports.normalizeTimeValue = normalizeTimeValue;
module.exports.isPastDate = isPastDate;
module.exports.isPastSlot = isPastSlot;
module.exports.formatDatePart = formatDatePart;
module.exports.computeQueueEstimate = computeQueueEstimate;
module.exports.computeVisitTiming = computeVisitTiming;
