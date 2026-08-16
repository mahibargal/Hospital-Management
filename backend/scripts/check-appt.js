const { query } = require('../src/config/db');
const id = '85b208bf-52e4-4c56-a45c-86ffd597481f';
query(
  `SELECT id, status, appointment_date, appointment_time, queue_number, doctor_id, actual_start_time
   FROM appointments WHERE id = $1`,
  [id]
).then((r) => {
  console.log(r.rows[0] || 'not found');
  process.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
