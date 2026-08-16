const { query } = require('../config/db');
const { formatDatePart } = require('./queueService');

const TURN_ALERTS = {
  0: {
    title: "It's Your Turn!",
    message: 'Yeah, it\'s your turn! Please proceed to the doctor now.',
  },
  1: {
    title: '1 Patient Left',
    message: 'Only 1 patient left before your turn. Please be ready!',
  },
  2: {
    title: '2 Patients Left',
    message: '2 patients left before your turn. Please stay nearby.',
  },
  3: {
    title: '3 Patients Left',
    message: '3 patients left before your turn. Your turn is coming up soon.',
  },
};

class NotificationService {
  static async create({ userId, type, title, message, channel = 'in_app', metadata = {} }) {
    await query(
      `INSERT INTO notifications (user_id, type, title, message, channel, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, type, title, message, channel, JSON.stringify(metadata)]
    );
  }

  static async notifyQueueTurnAlerts(doctorId, sessionDate, currentServing) {
    const datePart = formatDatePart(sessionDate);
    const doctor = await query('SELECT first_name, last_name FROM doctors WHERE id = $1', [doctorId]);
    if (doctor.rows.length === 0) return [];

    const doctorName = `Dr. ${doctor.rows[0].first_name} ${doctor.rows[0].last_name}`;
    const alerts = [];

    const milestones = [
      { queueNum: currentServing, patientsAhead: 0 },
      { queueNum: currentServing + 1, patientsAhead: 1 },
      { queueNum: currentServing + 2, patientsAhead: 2 },
      { queueNum: currentServing + 3, patientsAhead: 3 },
    ];

    for (const { queueNum, patientsAhead } of milestones) {
      const appt = await query(
        `SELECT a.id, a.patient_id, p.user_id
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         WHERE a.doctor_id = $1 AND a.appointment_date = $2 AND a.queue_number = $3
           AND a.status IN ('confirmed', 'waiting', 'scheduled', 'in_progress')`,
        [doctorId, datePart, queueNum]
      );
      if (appt.rows.length === 0) continue;

      const template = TURN_ALERTS[patientsAhead];
      const row = appt.rows[0];
      const message = `${template.message} (${doctorName})`;

      await this.create({
        userId: row.user_id,
        type: 'queue_turn_alert',
        title: template.title,
        message,
        channel: 'push',
        metadata: {
          patientsAhead,
          queueNumber: queueNum,
          doctorId,
          appointmentId: row.id,
          playSound: true,
          vibrate: true,
        },
      });

      alerts.push({
        patientId: row.patient_id,
        userId: row.user_id,
        title: template.title,
        message,
        patientsAhead,
        queueNumber: queueNum,
        playSound: true,
        vibrate: true,
      });
    }

    return alerts;
  }

  static async notifyQueueUpdate(doctorId, sessionDate) {
    const appointments = await query(
      `SELECT a.queue_number, a.estimated_time, p.user_id, d.first_name, d.last_name
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN doctors d ON d.id = a.doctor_id
       WHERE a.doctor_id = $1 AND a.appointment_date = $2
         AND a.status IN ('confirmed', 'waiting', 'scheduled')`,
      [doctorId, sessionDate]
    );

    for (const appt of appointments.rows) {
      await this.create({
        userId: appt.user_id,
        type: 'queue_update',
        title: 'Queue Updated',
        message: `Your estimated time with Dr. ${appt.first_name} ${appt.last_name} has been updated.`,
        metadata: { queueNumber: appt.queue_number, estimatedTime: appt.estimated_time },
      });
    }
  }

  static async getUserNotifications(userId, { page = 1, limit = 20, unreadOnly = false } = {}) {
    const offset = (page - 1) * limit;
    let where = 'WHERE user_id = $1';
    const params = [userId];
    if (unreadOnly) where += ' AND is_read = false';

    const count = await query(`SELECT COUNT(*) FROM notifications ${where}`, params);
    params.push(limit, offset);
    const data = await query(
      `SELECT * FROM notifications ${where} ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      params
    );

    return {
      notifications: data.rows,
      total: parseInt(count.rows[0].count, 10),
      page,
      totalPages: Math.ceil(parseInt(count.rows[0].count, 10) / limit),
    };
  }
}

module.exports = NotificationService;
