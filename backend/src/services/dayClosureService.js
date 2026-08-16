const { query } = require('../config/db');
const QueueService = require('./queueService');
const NotificationService = require('./notificationService');
const websocketService = require('./websocketService');
const {
  getLocalDateStr,
  normalizeTimeValue,
  parseAppointmentDateTime,
} = require('./queueService');

const ACTIVE_STATUSES = "('scheduled', 'confirmed', 'waiting', 'in_progress')";
const CLOSURE_BUFFER_MINUTES = 60;
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

function getLastAppointmentSlotTime(schedule, slotDuration = 15) {
  if (!schedule || schedule.is_working === false || schedule.is_working === 0) return null;

  const sessions = [];
  if (schedule.morning_start && schedule.morning_end) {
    sessions.push([
      normalizeTimeValue(schedule.morning_start),
      normalizeTimeValue(schedule.lunch_start || schedule.morning_end),
    ]);
  }
  if (schedule.evening_start && schedule.evening_end) {
    sessions.push([
      normalizeTimeValue(schedule.lunch_end || schedule.evening_start),
      normalizeTimeValue(schedule.evening_end),
    ]);
  }

  let lastSlot = null;
  for (const [start, end] of sessions) {
    let current = start;
    while (current < end) {
      lastSlot = current;
      const [h, m] = current.split(':').map(Number);
      const totalMin = h * 60 + m + slotDuration;
      const nh = Math.floor(totalMin / 60);
      const nm = totalMin % 60;
      current = `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
      if (current >= end) break;
    }
  }
  return lastSlot;
}

function isClosureTimeReached(datePart, lastSlotTime, bufferMinutes = CLOSURE_BUFFER_MINUTES) {
  if (!lastSlotTime) return false;
  const slotEnd = parseAppointmentDateTime(datePart, `${lastSlotTime}:00`);
  slotEnd.setMinutes(slotEnd.getMinutes() + bufferMinutes);
  return Date.now() >= slotEnd.getTime();
}

class DayClosureService {
  constructor() {
    this.timer = null;
    this.running = false;
  }

  start() {
    if (this.timer) return;
    const tick = () => this.run().catch((err) => console.error('[DayClosure]', err.message));
    tick();
    this.timer = setInterval(tick, CHECK_INTERVAL_MS);
    console.log(`[DayClosure] Auto-cancel scheduled every ${CHECK_INTERVAL_MS / 60000} min (${CLOSURE_BUFFER_MINUTES} min after last slot)`);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async run() {
    if (this.running) return;
    this.running = true;
    try {
      const today = getLocalDateStr();
      const dayOfWeek = new Date(`${today}T12:00:00`).getDay();

      const doctors = await query(
        `SELECT DISTINCT d.id, d.slot_duration, d.first_name, d.last_name
         FROM doctors d
         JOIN appointments a ON a.doctor_id = d.id AND a.appointment_date = $1
         WHERE a.status IN ${ACTIVE_STATUSES}`,
        [today]
      );

      for (const doctor of doctors.rows) {
        await this.closeDoctorDayIfDue(doctor, today, dayOfWeek);
      }
    } finally {
      this.running = false;
    }
  }

  async closeDoctorDayIfDue(doctor, today, dayOfWeek) {
    const scheduleRes = await query(
      `SELECT * FROM doctor_schedules WHERE doctor_id = $1 AND day_of_week = $2 AND is_working = true`,
      [doctor.id, dayOfWeek]
    );
    if (scheduleRes.rows.length === 0) return;

    const lastSlot = getLastAppointmentSlotTime(scheduleRes.rows[0], doctor.slot_duration || 15);
    if (!isClosureTimeReached(today, lastSlot)) return;

    const pending = await query(
      `SELECT a.id, a.patient_id, p.user_id
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE a.doctor_id = $1 AND a.appointment_date = $2 AND a.status IN ${ACTIVE_STATUSES}`,
      [doctor.id, today]
    );
    if (pending.rows.length === 0) return;

    const reason = `Auto-cancelled: clinic closed for the day (${CLOSURE_BUFFER_MINUTES} min after last appointment at ${lastSlot})`;

    await query(
      `UPDATE appointments
       SET status = 'cancelled', cancellation_reason = $1, queue_number = NULL, estimated_time = NULL, updated_at = NOW()
       WHERE doctor_id = $2 AND appointment_date = $3 AND status IN ${ACTIVE_STATUSES}`,
      [reason, doctor.id, today]
    );

    await QueueService.reorderQueueBySlot(doctor.id, today);

    const doctorName = `Dr. ${doctor.first_name} ${doctor.last_name}`;
    for (const appt of pending.rows) {
      if (!appt.user_id) continue;
      await NotificationService.create({
        userId: appt.user_id,
        type: 'appointment_cancelled',
        title: 'Appointment Cancelled',
        message: `Your appointment with ${doctorName} today was cancelled because the clinic day has ended.`,
        metadata: { appointmentId: appt.id, reason: 'day_closure' },
      }).catch(() => {});
    }

    await websocketService.broadcastQueueUpdate(doctor.id, today);
    console.log(`[DayClosure] Cancelled ${pending.rows.length} appointment(s) for ${doctorName} on ${today}`);
  }
}

module.exports = new DayClosureService();
