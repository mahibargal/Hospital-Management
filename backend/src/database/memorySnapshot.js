const fs = require('fs');
const path = require('path');

const SNAPSHOT_DIR = path.join(__dirname, '../../.data');
const SNAPSHOT_PATH = path.join(SNAPSHOT_DIR, 'memory-snapshot.json');

const TABLE_ORDER = [
  'hospitals', 'specializations', 'departments', 'users',
  'admins', 'doctors', 'patients', 'receptionists',
  'doctor_schedules', 'doctor_breaks', 'loyalty_rules',
  'appointments', 'queue_sessions', 'visits',
  'prescriptions', 'prescription_medicines', 'medical_documents',
  'invoices', 'payments', 'reviews', 'favorite_doctors',
  'notifications', 'announcements', 'audit_logs',
];

function persistEnabled() {
  return process.env.MEMORY_DB_PERSIST !== 'false';
}

function snapshotExists() {
  return fs.existsSync(SNAPSHOT_PATH);
}

async function exportSnapshot(pool) {
  const data = { exportedAt: new Date().toISOString(), tables: {} };
  for (const table of TABLE_ORDER) {
    try {
      const result = await pool.query(`SELECT * FROM ${table}`);
      data.tables[table] = result.rows;
    } catch {
      data.tables[table] = [];
    }
  }
  return data;
}

async function importSnapshot(pool, snapshot) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const table of TABLE_ORDER) {
      const rows = snapshot.tables?.[table] || [];
      if (rows.length === 0) continue;

      const cols = Object.keys(rows[0]);
      for (const row of rows) {
        const values = cols.map((c) => row[c]);
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        await client.query(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
          values
        );
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function saveMemorySnapshot(pool) {
  if (!persistEnabled() || !pool) return;
  try {
    const snapshot = await exportSnapshot(pool);
    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot));
    console.log('[Memory DB] Snapshot saved to', SNAPSHOT_PATH);
  } catch (err) {
    console.error('[Memory DB] Failed to save snapshot:', err.message);
  }
}

function clearMemorySnapshot() {
  if (fs.existsSync(SNAPSHOT_PATH)) {
    fs.unlinkSync(SNAPSHOT_PATH);
    console.log('[Memory DB] Snapshot cleared');
  }
}

module.exports = {
  SNAPSHOT_PATH,
  snapshotExists,
  importSnapshot,
  saveMemorySnapshot,
  clearMemorySnapshot,
};
