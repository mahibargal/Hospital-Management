/** Complete flow: book today slot → call next → complete → double-complete blocked */
const BASE = 'http://localhost:5000/api';
const SLUG = 'city-care';

async function req(path, { method = 'GET', token, body, params } = {}) {
  const url = new URL(`${BASE}${path}`);
  if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = { 'Content-Type': 'application/json', 'X-Hospital-Slug': SLUG };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function main() {
  const date = today();
  const docLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'dr.sarah@city-care.com', password: 'Password@123', hospitalSlug: SLUG },
  });
  const patLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'rohit.patel@city-care.com', password: 'Password@123', hospitalSlug: SLUG },
  });
  const dToken = docLogin.data.data.token;
  const pToken = patLogin.data.data.token;

  const doctors = await req('/doctors', { token: pToken });
  const doctorId = doctors.data.data?.find((d) => d.email === 'dr.sarah@city-care.com')?.id
    || doctors.data.data?.[0]?.id;
  const slots = await req(`/doctors/${doctorId}/slots?date=${date}`, { token: pToken });
  const free = (slots.data.data || []).find((s) => s.available);
  if (!free) {
    console.log('SKIP happy path — no free slot today');
    process.exit(0);
  }

  const book = await req('/appointments', {
    method: 'POST',
    token: pToken,
    body: { doctorId, appointmentDate: date, appointmentTime: `${free.time}:00` },
  });
  if (!book.ok) {
    console.log('SKIP happy path — book failed:', book.data.message);
    process.exit(0);
  }
  const apptId = book.data.data.id;

  await req('/doctor/queue/call-next', { method: 'POST', token: dToken, params: { date } });

  const complete = await req('/doctor/queue/complete', {
    method: 'POST',
    token: dToken,
    params: { date },
    body: { appointmentId: apptId },
  });
  console.log('Complete new patient:', complete.ok ? 'PASS' : `FAIL — ${complete.data.message}`);

  const again = await req('/doctor/queue/complete', {
    method: 'POST',
    token: dToken,
    params: { date },
    body: { appointmentId: apptId },
  });
  console.log('Double complete:', again.status === 400 && again.data.message?.includes('already completed') ? 'PASS' : `FAIL — ${again.data.message}`);

  process.exit(complete.ok && again.status === 400 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
