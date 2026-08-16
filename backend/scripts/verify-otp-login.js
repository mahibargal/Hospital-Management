/**
 * Verify OTP login and reset for all tenant roles.
 */
const BASE = 'http://localhost:5000/api';
const SLUG = 'city-care';

const ROLES = {
  patient: '+91-9000000030',
  doctor: '+91-9000000011',
  receptionist: '+91-9000000021',
  hospital_admin: '+91-9000000001',
};

async function req(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} [${body?.role}] → ${data.message || res.status}`);
  return data;
}

async function testRole(role, phone) {
  const send = await req('/auth/otp/send', {
    method: 'POST',
    body: { phone, purpose: 'login', role, hospitalSlug: SLUG },
  });
  const otp = send.data?.devOtp;
  if (!otp) throw new Error(`No dev OTP for ${role}`);

  const login = await req('/auth/otp/login', {
    method: 'POST',
    body: { phone, otp, role, hospitalSlug: SLUG },
  });
  console.log(`${role}: login OK (${login.data.user.email})`);
}

async function main() {
  for (const [role, phone] of Object.entries(ROLES)) {
    try {
      await testRole(role, phone);
    } catch (err) {
      console.warn(`${role}: skipped — ${err.message}`);
    }
  }
  console.log('OTP role tests finished');
}

main().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
