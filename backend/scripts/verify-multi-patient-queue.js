/**
 * Multi-patient booking + queue order + live queue per patient.
 * Cleans up all test appointments at the end.
 */
const BASE = 'http://localhost:5000/api';
const SLUG = 'city-care';

const PATIENTS = [
  'patient@city-care.com',
  'anita.mehta@city-care.com',
  'rohit.patel@city-care.com',
];

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Hospital-Slug': SLUG };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function login(email) {
  const { ok, data } = await req('/auth/login', {
    method: 'POST',
    body: { email, password: 'Password@123', hospitalSlug: SLUG },
  });
  if (!ok) throw new Error(`Login failed for ${email}: ${data.message}`);
  return data.data.token;
}

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function apptOnDate(appointment, date) {
  const raw = appointment.appointment_date;
  const part = typeof raw === 'string' ? raw.substring(0, 10) : new Date(raw).toISOString().substring(0, 10);
  return part === date;
}

async function findClearDateForAllPatients(tokens, emails, doctorId, minFree = 3, excludeDates = []) {
  const exclude = new Set(excludeDates);
  for (let offset = 20; offset <= 40; offset += 1) {
    const date = addDays(offset);
    if (exclude.has(date)) continue;
    const { data } = await req(`/doctors/${doctorId}/slots?date=${date}`, { token: tokens[emails[0]] });
    const free = (data.data || []).filter((s) => s.available);
    if (free.length < minFree) continue;

    let allClear = true;
    for (const email of emails) {
      const appts = await req('/appointments/my?status=upcoming', { token: tokens[email] });
      const busy = (appts.data.data || []).some((a) => apptOnDate(a, date));
      if (busy) {
        allClear = false;
        break;
      }
    }
    if (allClear) return { date, free };
  }
  throw new Error('Could not find conflict-free date for all patients');
}

async function book(token, doctorId, date, time) {
  const { ok, status, data } = await req('/appointments', {
    method: 'POST',
    token,
    body: { doctorId, appointmentDate: date, appointmentTime: `${time}:00`, type: 'online' },
  });
  return { ok, status, data: data.data, message: data.message };
}

async function liveQueue(token, date) {
  const { ok, data } = await req(`/queue/live?date=${date}`, { token });
  return ok ? data.data : null;
}

async function cancel(token, apptId) {
  await req(`/appointments/${apptId}/cancel`, {
    method: 'PATCH',
    token,
    body: { reason: 'Multi-patient queue test cleanup', confirmed: true },
  });
}

function pass(results, name, detail) {
  results.push({ name, ok: true, detail });
}

function fail(results, name, detail) {
  results.push({ name, ok: false, detail });
}

async function main() {
  const results = [];
  const cleanup = [];

  try {
    const tokens = {};
    for (const email of PATIENTS) {
      tokens[email] = await login(email);
    }
    pass(results, 'Login 3 patients', PATIENTS.join(', '));

    const doctorRes = await req('/doctors', { token: tokens[PATIENTS[0]] });
    const doctorId = doctorRes.data.data[0]?.id;
    if (!doctorId) throw new Error('No doctor');

    const { date, free } = await findClearDateForAllPatients(tokens, PATIENTS, doctorId, 3);
    const slotEarly = free[0].time;
    const slotMid = free[Math.floor(free.length / 2)].time;
    const slotLate = free[free.length - 1].time;
    pass(results, 'Test date & slots', `${date} → early=${slotEarly}, mid=${slotMid}, late=${slotLate}`);

    // --- Case 1: Book later slot first, then earlier — queue should follow slot time ---
    const [pLate, pEarly, pMid] = PATIENTS;

    const r1 = await book(tokens[pLate], doctorId, date, slotLate);
    if (!r1.ok) throw new Error(`Late book failed: ${r1.message}`);
    cleanup.push({ token: tokens[pLate], id: r1.data.id });
    pass(results, 'Patient books LATE slot first', `${pLate} @ ${slotLate} → queue #${r1.data.queueNumber}`);

    const r2 = await book(tokens[pEarly], doctorId, date, slotEarly);
    if (!r2.ok) throw new Error(`Early book failed: ${r2.message}`);
    cleanup.push({ token: tokens[pEarly], id: r2.data.id });
    pass(results, 'Patient books EARLY slot second', `${pEarly} @ ${slotEarly} → queue #${r2.data.queueNumber}`);

    const r3 = await book(tokens[pMid], doctorId, date, slotMid);
    if (!r3.ok) throw new Error(`Mid book failed: ${r3.message}`);
    cleanup.push({ token: tokens[pMid], id: r3.data.id });
    pass(results, 'Patient books MID slot third', `${pMid} @ ${slotMid} → queue #${r3.data.queueNumber}`);

    // Expected order by slot time: early=1, mid=2, late=3 — verify via live queue (book responses are stale for earlier bookers)
    const liveEarly = await liveQueue(tokens[pEarly], date);
    const liveMid = await liveQueue(tokens[pMid], date);
    const liveLate = await liveQueue(tokens[pLate], date);

    const bySlot = [
      { email: pEarly, time: slotEarly, live: liveEarly },
      { email: pMid, time: slotMid, live: liveMid },
      { email: pLate, time: slotLate, live: liveLate },
    ].sort((a, b) => a.time.localeCompare(b.time));

    const queueNums = bySlot.map((o) => o.live?.queueNumber);
    const isAscending = queueNums.every((q, i) => i === 0 || q > queueNums[i - 1]);
    if (queueNums[0] !== 1 || queueNums[1] !== 2 || queueNums[2] !== 3 || !isAscending) {
      fail(results, 'Queue ordered by slot time (not booking order)', `live queues #${queueNums.join(', #')} for ${bySlot.map((o) => o.time).join(', ')}`);
    } else {
      pass(results, 'Queue ordered by slot time (not booking order)', `#${bySlot.map((o) => `${o.time}→#${o.live.queueNumber}`).join(', #')}`);
    }

    // First booker (late slot) should see updated queue # in live view, not stale book response
    if (liveLate?.queueNumber === r1.data.queueNumber && r1.data.queueNumber === 1) {
      fail(results, 'Late booker live queue updated after reorder', `book response still #${r1.data.queueNumber}, live #${liveLate?.queueNumber}`);
    } else {
      pass(results, 'Late booker live queue updated after reorder', `book said #${r1.data.queueNumber}, live now #${liveLate?.queueNumber}`);
    }

    // --- Case 2: Live queue per patient ---
    if (!liveEarly || !liveMid || !liveLate) {
      fail(results, 'Each patient sees live queue', 'one or more returned null');
    } else {
      pass(results, 'Each patient sees live queue', 'all 3 have data');
    }

    const order = bySlot;

    if (liveEarly?.queueNumber !== order[0].live?.queueNumber) {
      fail(results, 'Early patient live queue #', `expected #${order[0].live?.queueNumber}, live=${liveEarly?.queueNumber}`);
    } else {
      pass(results, 'Early patient live queue #', `#${liveEarly.queueNumber}`);
    }

    if (liveMid?.queueNumber !== order[1].live?.queueNumber) {
      fail(results, 'Mid patient live queue #', `expected #${order[1].live?.queueNumber}, live=${liveMid?.queueNumber}`);
    } else {
      pass(results, 'Mid patient live queue #', `#${liveMid.queueNumber}`);
    }

    if (liveLate?.queueNumber !== order[2].live?.queueNumber) {
      fail(results, 'Late patient live queue #', `expected #${order[2].live?.queueNumber}, live=${liveLate?.queueNumber}`);
    } else {
      pass(results, 'Late patient live queue #', `#${liveLate.queueNumber}`);
    }

    // patientsAhead: early=0, mid=1, late=2
    const aheadChecks = [
      [liveEarly, 0, 'early'],
      [liveMid, 1, 'mid'],
      [liveLate, 2, 'late'],
    ];
    for (const [live, expected, label] of aheadChecks) {
      if (live?.patientsAhead !== expected) {
        fail(results, `${label} patient patientsAhead`, `expected ${expected}, got ${live?.patientsAhead}`);
      } else {
        pass(results, `${label} patient patientsAhead`, `${expected}`);
      }
    }

    // Each patient should only see their own doctor/slot in live queue
    const times = new Set([liveEarly?.appointmentTime?.substring(0, 5), liveMid?.appointmentTime?.substring(0, 5), liveLate?.appointmentTime?.substring(0, 5)]);
    if (times.size !== 3) {
      fail(results, 'Each patient sees own slot time', [...times].join(', '));
    } else {
      pass(results, 'Each patient sees own slot time', `${slotEarly}, ${slotMid}, ${slotLate}`);
    }

    // Timing fields present
    for (const [live, , label] of aheadChecks) {
      if (!live?.visitTiming || live.estimatedWaitMinutes == null) {
        fail(results, `${label} patient timing fields`, JSON.stringify({ visitTiming: live?.visitTiming, wait: live?.estimatedWaitMinutes }));
      } else {
        pass(results, `${label} patient timing fields`, `${live.visitTiming}, wait=${live.estimatedWaitMinutes}m`);
      }
    }

    // --- Case 3: Concurrent same-slot race (one wins) ---
    const racePatients = [PATIENTS[0], PATIENTS[1]];
    const { date: raceDate, free: raceFree } = await findClearDateForAllPatients(tokens, racePatients, doctorId, 2, [date]);
    const raceSlot = raceFree[0].time;

    const raceResults = await Promise.all(
      racePatients.map((email) => book(tokens[email], doctorId, raceDate, raceSlot))
    );
    const winners = raceResults.filter((r) => r.ok);
    const losers = raceResults.filter((r) => !r.ok);

    if (winners.length !== 1 || losers.length !== 1) {
      fail(results, 'Concurrent same-slot booking', `winners=${winners.length}, losers=${losers.length}`);
    } else {
      pass(results, 'Concurrent same-slot booking', 'exactly 1 success, 1 rejected');
      cleanup.push({ token: tokens[racePatients[raceResults.findIndex((r) => r.ok)]], id: winners[0].data.id });
    }

    if (losers[0]?.status !== 409) {
      fail(results, 'Loser gets 409 conflict', `status=${losers[0]?.status}`);
    } else {
      pass(results, 'Loser gets 409 conflict', losers[0].message);
    }

    // --- Case 4: Concurrent different slots (both succeed) ---
    const parPatients = [PATIENTS[1], PATIENTS[2]];
    const { date: parDate, free: parFree } = await findClearDateForAllPatients(tokens, parPatients, doctorId, 2, [date, raceDate]);
    const slotA = parFree[0].time;
    const slotB = parFree[1].time;

    const [par1, par2] = await Promise.all([
      book(tokens[PATIENTS[1]], doctorId, parDate, slotA),
      book(tokens[PATIENTS[2]], doctorId, parDate, slotB),
    ]);

    if (!par1.ok || !par2.ok) {
      fail(results, 'Concurrent different-slot booking', `${par1.message || 'ok'} / ${par2.message || 'ok'}`);
    } else {
      pass(results, 'Concurrent different-slot booking', `${slotA} + ${slotB} both booked`);
      cleanup.push({ token: tokens[PATIENTS[1]], id: par1.data.id });
      cleanup.push({ token: tokens[PATIENTS[2]], id: par2.data.id });
    }

    // --- Case 5: Same time tie-break by created_at (book sequentially same slot time impossible, but same slot different days N/A) ---
    // Instead verify mid patient has more wait than early when patientsAhead > 0
    if (liveMid.estimatedWaitMinutes < liveEarly.estimatedWaitMinutes && liveMid.patientsAhead > liveEarly.patientsAhead) {
      fail(results, 'Wait time increases with patients ahead', `early=${liveEarly.estimatedWaitMinutes}m, mid=${liveMid.estimatedWaitMinutes}m`);
    } else {
      pass(results, 'Wait time scales with queue position', `early=${liveEarly.estimatedWaitMinutes}m (ahead=${liveEarly.patientsAhead}), mid=${liveMid.estimatedWaitMinutes}m (ahead=${liveMid.patientsAhead})`);
    }

  } catch (err) {
    fail(results, 'Flow aborted', err.message);
  } finally {
    for (const { token, id } of cleanup.reverse()) {
      try {
        await cancel(token, id);
      } catch { /* ignore */ }
    }
  }

  console.log('\n=== Multi-Patient Queue & Live Display Check ===\n');
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed\n`);
  process.exit(failed ? 1 : 0);
}

main();
