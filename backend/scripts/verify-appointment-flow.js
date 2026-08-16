/**
 * One-shot verification of book → queue → cancel/reschedule slot flow.
 * Creates test appointments and cleans them up.
 */
const BASE = 'http://localhost:5000/api';
const SLUG = 'city-care';

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Hospital-Slug': SLUG };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${data.message || res.status}`);
  return data;
}

async function login(email) {
  const { data } = await req('/auth/login', {
    method: 'POST',
    body: { email, password: 'Password@123', hospitalSlug: SLUG },
  });
  return data.token;
}

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

async function findBookableSlot(token, doctorId, startDay = 1) {
  for (let offset = startDay; offset <= startDay + 6; offset += 1) {
    const date = addDays(offset);
    const slots = await req(`/doctors/${doctorId}/slots?date=${date}`, { token });
    const free = (slots.data || []).find((s) => s.available);
    if (free) return { date, slot: free };
  }
  throw new Error('No bookable slot in next week');
}

async function main() {
  const results = [];
  const pass = (name, detail) => results.push({ name, ok: true, detail });
  const fail = (name, detail) => results.push({ name, ok: false, detail });

  let patientToken;
  let doctorId;
  let apptId;
  const patients = ['rohit.patel@city-care.com', 'anita.mehta@city-care.com', 'patient@city-care.com'];

  try {
    for (const email of patients) {
      try {
        patientToken = await login(email);
        pass('Patient login', email);
        break;
      } catch {
        /* try next */
      }
    }
    if (!patientToken) throw new Error('Could not login any test patient');

    const doctors = await req('/doctors', { token: patientToken });
    doctorId = doctors.data[0]?.id;
    if (!doctorId) throw new Error('No doctor found');
    pass('List doctors', doctorId);

    const first = await findBookableSlot(patientToken, doctorId, 1);
    pass('Slots available', `${first.date} ${first.slot.time}`);

    const booked = await req('/appointments', {
      method: 'POST',
      token: patientToken,
      body: {
        doctorId,
        appointmentDate: first.date,
        appointmentTime: `${first.slot.time}:00`,
        type: 'online',
      },
    });
    apptId = booked.data.id;
    if (!booked.data.queueNumber) throw new Error('Missing queueNumber after book');
    pass('Book appointment', `queue #${booked.data.queueNumber}, status=${booked.data.status || 'confirmed'}`);

    const live = await req(`/queue/live?date=${first.date}`, { token: patientToken });
    if (!live.data?.queueNumber) throw new Error('Live queue empty after book');
    pass('Live queue after book', `#${live.data.queueNumber}, wait ${live.data.estimatedWaitMinutes}m, timing=${live.data.visitTiming}`);

    const slotsAfterBook = await req(`/doctors/${doctorId}/slots?date=${first.date}`, { token: patientToken });
    const bookedSlot = slotsAfterBook.data.find((s) => s.time === first.slot.time);
    if (bookedSlot?.available !== false || bookedSlot?.reason !== 'booked') {
      fail('Slot marked booked', JSON.stringify(bookedSlot));
    } else {
      pass('Slot marked booked', first.slot.time);
    }

    const second = await findBookableSlot(patientToken, doctorId, 3);
    if (second.date === first.date) throw new Error('Could not find different date for reschedule test');

    const rescheduled = await req(`/appointments/${apptId}/reschedule`, {
      method: 'PATCH',
      token: patientToken,
      body: { appointmentDate: second.date, appointmentTime: `${second.slot.time}:00` },
    });
    if (!rescheduled.data.queueNumber) throw new Error('Missing queueNumber after reschedule');
    pass('Reschedule to new date', `${second.date} ${second.slot.time} → queue #${rescheduled.data.queueNumber}, status=${rescheduled.data.status}`);

    const slotsOldFreed = await req(`/doctors/${doctorId}/slots?date=${first.date}`, { token: patientToken });
    const oldSlot = slotsOldFreed.data.find((s) => s.time === first.slot.time);
    if (oldSlot?.available !== true) {
      fail('Old slot freed after reschedule', JSON.stringify(oldSlot));
    } else {
      pass('Old slot freed after reschedule', first.slot.time);
    }

    const slotsNewTaken = await req(`/doctors/${doctorId}/slots?date=${second.date}`, { token: patientToken });
    const newSlot = slotsNewTaken.data.find((s) => s.time === second.slot.time);
    if (newSlot?.available !== false) {
      fail('New slot blocked after reschedule', JSON.stringify(newSlot));
    } else {
      pass('New slot blocked after reschedule', second.slot.time);
    }

    await req(`/appointments/${apptId}/cancel`, {
      method: 'PATCH',
      token: patientToken,
      body: { reason: 'Automated flow verification test cleanup', confirmed: true },
    });
    apptId = null;
    pass('Cancel frees slot', 'appointment removed');

    const slotsAfterCancel = await req(`/doctors/${doctorId}/slots?date=${second.date}`, { token: patientToken });
    const freed = slotsAfterCancel.data.find((s) => s.time === second.slot.time);
    if (freed?.available !== true) {
      fail('Slot freed after cancel', JSON.stringify(freed));
    } else {
      pass('Slot freed after cancel', second.slot.time);
    }
  } catch (err) {
    fail('Flow aborted', err.message);
    if (apptId && patientToken) {
      try {
        await req(`/appointments/${apptId}/cancel`, {
          method: 'PATCH',
          token: patientToken,
          body: { reason: 'Automated test cleanup after failure', confirmed: true },
        });
      } catch { /* ignore */ }
    }
  }

  console.log('\n=== Appointment / Queue Flow Check ===\n');
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed\n`);
  process.exit(failed ? 1 : 0);
}

main();
