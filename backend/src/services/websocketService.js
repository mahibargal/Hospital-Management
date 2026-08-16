const jwt = require('jsonwebtoken');
const jwtConfig = require('../config/jwt');
const QueueService = require('./queueService');
const NotificationService = require('./notificationService');
const { getLocalDateStr } = QueueService;
const { query } = require('../config/db');

class WebSocketService {
  constructor() {
    this.wss = null;
    /** @type {Map<WebSocket, { userId: string, role: string, subscriptions: Set<string> }>} */
    this.clients = new Map();
  }

  init(wss) {
    this.wss = wss;
    wss.on('connection', (ws, req) => {
      try {
        const url = new URL(req.url, `http://${req.headers.host}`);
        const token = url.searchParams.get('token');
        if (!token) {
          ws.close(4001, 'Authentication required');
          return;
        }

        const decoded = jwt.verify(token, jwtConfig.secret);
        this.clients.set(ws, {
          userId: decoded.userId,
          role: null,
          doctorId: null,
          patientId: null,
          subscriptions: new Set(),
        });

        ws.on('message', (raw) => this.handleMessage(ws, raw));
        ws.on('close', () => this.clients.delete(ws));
        ws.on('error', () => this.clients.delete(ws));

        ws.send(JSON.stringify({ type: 'connected', message: 'WebSocket connected' }));
      } catch {
        ws.close(4001, 'Invalid token');
      }
    });
  }

  async handleMessage(ws, raw) {
    try {
      const msg = JSON.parse(raw.toString());
      const client = this.clients.get(ws);
      if (!client) return;

      if (msg.type === 'subscribe') {
        await this.subscribe(ws, client, msg);
      } else if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', message: err.message }));
    }
  }

  async subscribe(ws, client, { channel, doctorId, date, patientId }) {
    if (channel !== 'queue') return;

    const sessionDate = date || getLocalDateStr();

    // Resolve role-specific IDs from DB if not provided
    const userRes = await query(
      `SELECT u.role, d.id as doctor_id, p.id as patient_id
       FROM users u
       LEFT JOIN doctors d ON d.user_id = u.id
       LEFT JOIN patients p ON p.user_id = u.id
       WHERE u.id = $1`,
      [client.userId]
    );
    if (userRes.rows.length === 0) return;

    const user = userRes.rows[0];
    client.role = user.role;
    client.doctorId = doctorId || user.doctor_id;
    client.patientId = patientId || user.patient_id;

    if (client.role === 'doctor' && client.doctorId) {
      const key = `queue:doctor:${client.doctorId}:${sessionDate}`;
      client.subscriptions.add(key);
      const data = await QueueService.getDoctorQueue(client.doctorId, sessionDate);
      ws.send(JSON.stringify({ type: 'queue:doctor', channel: key, data }));
    }

    if (client.role === 'patient' && client.patientId) {
      const key = `queue:patient:${client.patientId}:${sessionDate}`;
      client.subscriptions.add(key);
      const data = await QueueService.getPatientQueueStatus(client.patientId, sessionDate);
      ws.send(JSON.stringify({ type: 'queue:patient', channel: key, data }));
    }

    if (['receptionist', 'admin', 'hospital_admin'].includes(client.role) && doctorId) {
      if (client.role === 'receptionist') {
        const rec = await query(
          'SELECT doctor_id FROM receptionists WHERE user_id = $1',
          [client.userId]
        );
        if (rec.rows.length === 0 || rec.rows[0].doctor_id !== doctorId) {
          ws.send(JSON.stringify({ type: 'error', message: 'Access denied for this doctor queue' }));
          return;
        }
      } else {
        const adminUser = await query('SELECT hospital_id FROM users WHERE id = $1', [client.userId]);
        const doc = await query('SELECT hospital_id FROM doctors WHERE id = $1', [doctorId]);
        if (
          adminUser.rows.length === 0
          || doc.rows.length === 0
          || doc.rows[0].hospital_id !== adminUser.rows[0].hospital_id
        ) {
          ws.send(JSON.stringify({ type: 'error', message: 'Access denied for this doctor queue' }));
          return;
        }
      }

      const key = `queue:doctor:${doctorId}:${sessionDate}`;
      client.subscriptions.add(key);
      const data = await QueueService.getDoctorQueue(doctorId, sessionDate);
      ws.send(JSON.stringify({ type: 'queue:doctor', channel: key, data }));
    }

    ws.send(JSON.stringify({ type: 'subscribed', subscriptions: [...client.subscriptions] }));
  }

  send(ws, payload) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  async sendQueueTurnAlerts(doctorId, sessionDate, currentServing) {
    if (!this.wss) return;

    const alerts = await NotificationService.notifyQueueTurnAlerts(doctorId, sessionDate, currentServing);
    for (const alert of alerts) {
      for (const [ws, client] of this.clients.entries()) {
        if (client.role === 'patient' && client.patientId === alert.patientId) {
          this.send(ws, { type: 'queue:turn_alert', alert });
          break;
        }
      }
    }
  }

  async broadcastQueueUpdate(doctorId, sessionDate) {
    if (!this.wss) return;

    const date = sessionDate || getLocalDateStr();
    const doctorKey = `queue:doctor:${doctorId}:${date}`;

    let doctorData;
    try {
      doctorData = await QueueService.getDoctorQueue(doctorId, date);
    } catch {
      return;
    }

    for (const [ws, client] of this.clients.entries()) {
      if (client.subscriptions.has(doctorKey)) {
        this.send(ws, { type: 'queue:doctor', channel: doctorKey, data: doctorData });
      }
    }

    // Push updates to every subscribed patient (including skipped/cleared → data may be null)
    for (const [ws, client] of this.clients.entries()) {
      if (client.role !== 'patient' || !client.patientId) continue;
      const patientKey = `queue:patient:${client.patientId}:${date}`;
      if (!client.subscriptions.has(patientKey)) continue;

      try {
        const data = await QueueService.getPatientQueueStatus(client.patientId, date);
        this.send(ws, { type: 'queue:patient', channel: patientKey, data });
      } catch {
        this.send(ws, { type: 'queue:patient', channel: patientKey, data: null });
      }
    }
  }
}

module.exports = new WebSocketService();
