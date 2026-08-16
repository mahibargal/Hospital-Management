const BASE = 'http://localhost:5000/api';
const SLUG = 'city-care';

async function main() {
  const login = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Hospital-Slug': SLUG },
    body: JSON.stringify({ email: 'anita.mehta@city-care.com', password: 'Password@123', hospitalSlug: SLUG }),
  }).then((r) => r.json());

  const token = login.data.token;
  const headers = { Authorization: `Bearer ${token}`, 'X-Hospital-Slug': SLUG };

  const upcoming = await fetch(`${BASE}/appointments/my?status=upcoming&limit=50`, { headers }).then((r) => r.json());
  const all = await fetch(`${BASE}/appointments/my?limit=50`, { headers }).then((r) => r.json());

  console.log('=== UPCOMING ===');
  for (const a of upcoming.data || []) {
    console.log(JSON.stringify({
      id: a.id,
      date: a.appointment_date,
      time: a.appointment_time,
      status: a.status,
      doctor: `${a.doctor_first} ${a.doctor_last}`,
    }));
  }
  console.log('\n=== ALL (recent) ===');
  for (const a of (all.data || []).slice(0, 15)) {
    console.log(JSON.stringify({
      id: a.id,
      date: a.appointment_date,
      time: a.appointment_time,
      status: a.status,
      doctor: `${a.doctor_first} ${a.doctor_last}`,
    }));
  }
}

main().catch(console.error);
