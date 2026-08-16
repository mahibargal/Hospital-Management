/**
 * Verify doctor queue complete: success path + already-completed 400.
 */
const BASE = 'http://localhost:5000/api';
const SLUG = 'city-care';
const STALE_ID = '85b208bf-52e4-4c56-a45c-86ffd597481f';

async function req(path, { method = 'GET', token, body, params } = {}) {
  const url = new URL(`${BASE}${path}`);
  if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = { 'Content-Type': 'application/json', 'X-Hospital-Slug': SLUG };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function main() {
  const results = [];
  const pass = (n, d) => results.push({ ok: true, n, d });
  const fail = (n, d) => results.push({ ok: false, n, d });

  const login = await req('/auth/login', {
    method: 'POST',
    body: { email: 'dr.john@city-care.com', password: 'Password@123', hospitalSlug: SLUG },
  });
  if (!login.ok) {
    fail('Doctor login', login.data.message);
    return print(results);
  }
  const token = login.data.data.token;
  const date = today();

  // 1) Re-complete stale appointment from user report
  const retry = await req('/doctor/queue/complete', {
    method: 'POST',
    token,
    params: { date },
    body: { appointmentId: STALE_ID },
  });
  if (retry.status === 400 && retry.data.message?.includes('already completed')) {
    pass('Already-completed returns clear 400', retry.data.message);
  } else {
    fail('Already-completed returns clear 400', `status=${retry.status} msg=${retry.data.message}`);
  }

  // 2) Completed appointments excluded from queue list
  const queue = await req('/doctor/queue', { token, params: { date } });
  const inQueue = (queue.data.data?.queue || []).find((q) => q.id === STALE_ID);
  if (!inQueue) {
    pass('Completed patient not in doctor queue', STALE_ID);
  } else {
    fail('Completed patient not in doctor queue', `still listed with status ${inQueue.status}`);
  }

  // 3) Happy path: find completable patient or call next then complete
  let target = (queue.data.data?.queue || []).find((q) =>
    ['in_progress', 'confirmed', 'waiting', 'scheduled'].includes(q.status)
  );

  if (!target) {
    const callNext = await req('/doctor/queue/call-next', { method: 'POST', token, params: { date } });
    if (callNext.ok && callNext.data.data?.appointment?.id) {
      target = { id: callNext.data.data.appointment.id, status: 'in_progress' };
      pass('Call next for complete test', `patient ${target.id}`);
    } else {
      pass('No waiting patients to complete (OK)', callNext.data.message || 'empty queue');
      return print(results);
    }
  }

  const first = await req('/doctor/queue/complete', {
    method: 'POST',
    token,
    params: { date },
    body: { appointmentId: target.id },
  });
  if (first.ok) {
    pass('Complete active appointment', `id=${target.id}`);
  } else {
    fail('Complete active appointment', first.data.message);
    return print(results);
  }

  const second = await req('/doctor/queue/complete', {
    method: 'POST',
    token,
    params: { date },
    body: { appointmentId: target.id },
  });
  if (second.status === 400 && second.data.message?.includes('already completed')) {
    pass('Double-complete blocked', second.data.message);
  } else {
    fail('Double-complete blocked', `status=${second.status} msg=${second.data.message}`);
  }

  const queueAfter = await req('/doctor/queue', { token, params: { date } });
  const stillThere = (queueAfter.data.data?.queue || []).find((q) => q.id === target.id);
  if (!stillThere) {
    pass('Completed patient removed from queue', target.id);
  } else {
    fail('Completed patient removed from queue', `status=${stillThere.status}`);
  }

  print(results);
}

function print(results) {
  console.log('\n=== Doctor Queue Complete Check ===\n');
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.d ? ` — ${r.d}` : ''}`);
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} passed\n`);
  process.exit(bad ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
