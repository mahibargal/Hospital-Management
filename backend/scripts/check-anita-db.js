const { query } = require('../src/config/db');

async function main() {
  const r = await query(
    `SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.queue_number, a.created_at,
            d.first_name, d.last_name
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     JOIN users u ON u.id = p.user_id
     JOIN doctors d ON d.id = a.doctor_id
     WHERE u.email = 'anita.mehta@city-care.com'
       AND a.appointment_date >= CURRENT_DATE - 1
       AND a.status NOT IN ('cancelled', 'completed')
     ORDER BY a.appointment_date, a.appointment_time`
  );
  console.log(r.rows);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
