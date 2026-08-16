/**
 * Normalize appointment_date from API (DATE column often arrives as ISO timestamp).
 * Always returns YYYY-MM-DD in the calendar sense stored in the database.
 */
export function appointmentDateStr(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
  }
  return String(value).substring(0, 10);
}

/** Local calendar Date for display (no timezone day shift). */
export function parseAppointmentDate(value) {
  const str = appointmentDateStr(value);
  const [y, m, d] = str.split('-').map(Number);
  if (!y || !m || !d) return new Date(NaN);
  return new Date(y, m - 1, d);
}

export function isSameAppointmentDate(value, yyyyMmDd) {
  return appointmentDateStr(value) === yyyyMmDd;
}

export function localTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
