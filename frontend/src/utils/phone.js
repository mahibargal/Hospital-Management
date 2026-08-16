export function normalizePhoneDigits(phone) {
  return String(phone || '').replace(/\D/g, '');
}

export function validateMobileNumber(phone) {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return 'Mobile number is required';
  if (digits.length < 10) return 'Enter a valid 10-digit mobile number';
  return null;
}
