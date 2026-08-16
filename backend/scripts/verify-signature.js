/**
 * Verify doctor signature upload and prescription PDF embedding.
 */
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:5000/api';
const SLUG = 'city-care';

async function req(pathname, { method = 'GET', token, body, headers = {}, raw = false } = {}) {
  const h = { 'X-Hospital-Slug': SLUG, ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: h,
    body,
  });
  if (raw) return res;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${pathname} → ${data.message || res.status}`);
  return data;
}

async function login(email, role = 'doctor') {
  const { data } = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password@123', role, hospitalSlug: SLUG }),
  });
  return data.token;
}

async function main() {
  const token = await login('dr.john@city-care.com', 'doctor');
  console.log('Logged in as doctor');

  const pngPath = path.join(__dirname, 'test-signature.png');
  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
  fs.writeFileSync(pngPath, Buffer.from(pngBase64, 'base64'));

  const form = new FormData();
  form.append('signature', new Blob([fs.readFileSync(pngPath)], { type: 'image/png' }), 'signature.png');

  const uploadRes = await fetch(`${BASE}/doctor/signature`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'X-Hospital-Slug': SLUG },
    body: form,
  });
  const uploadData = await uploadRes.json();
  if (!uploadRes.ok) throw new Error(`Upload failed: ${uploadData.message}`);
  console.log('Signature uploaded:', uploadData.data.signatureUrl);

  const sigRes = await fetch(`${BASE}/doctor/signature`, {
    headers: { Authorization: `Bearer ${token}`, 'X-Hospital-Slug': SLUG },
  });
  if (!sigRes.ok) throw new Error('Could not fetch signature file');
  console.log('Signature file served:', sigRes.headers.get('content-type'));

  const me = await req('/auth/me', { token, headers: { 'Content-Type': 'application/json' } });
  if (!me.data.profile?.signature_url) throw new Error('signature_url missing from profile');
  console.log('Profile has signature_url');

  const prescriptions = await req('/prescriptions', { token, headers: { 'Content-Type': 'application/json' } });
  const prescriptionId = prescriptions.data?.[0]?.id;
  if (!prescriptionId) {
    console.log('No existing prescription to test PDF — signature upload verified only');
    return;
  }

  const pdfRes = await fetch(`${BASE}/prescriptions/${prescriptionId}/pdf`, {
    headers: { Authorization: `Bearer ${token}`, 'X-Hospital-Slug': SLUG },
  });
  if (!pdfRes.ok) throw new Error('PDF download failed');
  const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
  const outPath = path.join(__dirname, 'test-signature-prescription.pdf');
  fs.writeFileSync(outPath, pdfBuffer);
  console.log('PDF generated:', outPath, `(${pdfBuffer.length} bytes)`);
}

main().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
