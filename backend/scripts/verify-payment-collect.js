/**
 * Verify flexible payment collection for doctor and receptionist.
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

async function main() {
  const doctorToken = await login('dr.sarah@city-care.com');
  const receptionToken = await login('reception2@city-care.com');

  const patients = await req('/reception/patients/search?q=anita', { token: receptionToken });
  const patient = patients.data?.[0];
  if (!patient) throw new Error('No test patient found');

  const bill = await req(`/reception/patients/${patient.id}/bill`, { token: receptionToken });
  console.log('Bill preview:', {
    patient: `${bill.data.patient.first_name} ${bill.data.patient.last_name}`,
    suggestedFee: bill.data.suggestedFee,
    invoice: bill.data.invoice?.invoice_number || 'none',
  });

  const customAmount = 350;
  const collected = await req('/reception/payments/collect', {
    method: 'POST',
    token: receptionToken,
    body: {
      patientId: patient.id,
      amount: customAmount,
      paymentMethod: 'cash',
      notes: 'verify-script custom amount',
    },
  });
  console.log('Reception collect:', collected.data);

  const doctorBill = await req(`/doctor/patients/${patient.id}/bill`, { token: doctorToken });
  console.log('Doctor bill after collect:', doctorBill.data.invoice?.status || 'no pending invoice');

  console.log('\nPayment collection OK');
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
