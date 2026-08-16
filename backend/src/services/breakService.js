const { query } = require('../config/db');
const { formatDatePart, normalizeTimeValue } = require('./queueService');

const FULL_DAY_TYPES = new Set(['vacation', 'holiday']);

function parseSlotDateTime(datePart, timeStr) {
  const t = normalizeTimeValue(timeStr);
  return new Date(`${datePart}T${t}:00`);
}

function addMinutesToDate(dt, minutes) {
  return new Date(dt.getTime() + minutes * 60 * 1000);
}

async function fetchBreaksForDate(doctorId, datePart) {
  const dayStart = `${datePart}T00:00:00`;
  const dayEnd = `${datePart}T23:59:59`;
  const result = await query(
    `SELECT id, break_type, start_datetime, end_datetime, reason
     FROM doctor_breaks
     WHERE doctor_id = $1
       AND start_datetime <= $3::timestamptz
       AND end_datetime >= $2::timestamptz
     ORDER BY start_datetime`,
    [doctorId, dayStart, dayEnd]
  );
  return result.rows;
}

async function fetchBreaksForDoctor(doctorId, fromDate, toDate) {
  const from = formatDatePart(fromDate);
  const to = formatDatePart(toDate || fromDate);
  const result = await query(
    `SELECT id, break_type, start_datetime, end_datetime, reason, created_at
     FROM doctor_breaks
     WHERE doctor_id = $1
       AND start_datetime <= ($3::date + INTERVAL '1 day')
       AND end_datetime >= $2::date
     ORDER BY start_datetime`,
    [doctorId, from, to]
  );
  return result.rows;
}

function slotOverlapsBreak(datePart, timeStr, slotDurationMinutes, breakRow) {
  const slotStart = parseSlotDateTime(datePart, timeStr);
  const slotEnd = addMinutesToDate(slotStart, slotDurationMinutes);
  const breakStart = new Date(breakRow.start_datetime);
  const breakEnd = new Date(breakRow.end_datetime);
  return slotStart < breakEnd && slotEnd > breakStart;
}

function getSlotBlockReason(datePart, timeStr, slotDurationMinutes, breaks) {
  for (const br of breaks) {
    if (slotOverlapsBreak(datePart, timeStr, slotDurationMinutes, br)) {
      if (FULL_DAY_TYPES.has(br.break_type)) return 'vacation';
      if (br.break_type === 'emergency') return 'emergency';
      return 'break';
    }
  }
  return null;
}

function isDateFullyBlocked(datePart, scheduleRow, breaks) {
  if (!scheduleRow || breaks.length === 0) return false;

  const fullDayBreaks = breaks.filter((b) => FULL_DAY_TYPES.has(b.break_type));
  if (fullDayBreaks.length === 0) return false;

  const workStart = scheduleRow.morning_start || scheduleRow.evening_start;
  const workEnd = scheduleRow.evening_end || scheduleRow.morning_end;
  if (!workStart || !workEnd) return fullDayBreaks.length > 0;

  const dayWorkStart = parseSlotDateTime(datePart, workStart);
  const dayWorkEnd = parseSlotDateTime(datePart, workEnd);

  return fullDayBreaks.some((b) => {
    const breakStart = new Date(b.start_datetime);
    const breakEnd = new Date(b.end_datetime);
    return breakStart <= dayWorkStart && breakEnd >= dayWorkEnd;
  });
}

async function checkSlotBlocked(doctorId, datePart, timeStr, slotDurationMinutes) {
  const breaks = await fetchBreaksForDate(doctorId, datePart);
  const reason = getSlotBlockReason(datePart, timeStr, slotDurationMinutes, breaks);
  if (!reason) return null;

  const labels = {
    vacation: 'Doctor is on vacation or holiday on this date',
    emergency: 'Doctor is unavailable due to an emergency block',
    break: 'Doctor is on a scheduled break at this time',
  };
  return labels[reason] || 'This time slot is not available';
}

function buildBreakDatetimes(body) {
  const { breakType, startDate, endDate, startTime, endTime, startDatetime, endDatetime } = body;
  const type = breakType || 'vacation';

  if (startDatetime && endDatetime) {
    return { breakType: type, start: new Date(startDatetime), end: new Date(endDatetime) };
  }

  const startDay = formatDatePart(startDate);
  const endDay = formatDatePart(endDate || startDate);

  if (FULL_DAY_TYPES.has(type)) {
    return {
      breakType: type,
      start: new Date(`${startDay}T00:00:00`),
      end: new Date(`${endDay}T23:59:59`),
    };
  }

  const startT = normalizeTimeValue(startTime || '09:00');
  const endT = normalizeTimeValue(endTime || '10:00');
  return {
    breakType: type,
    start: new Date(`${startDay}T${startT}:00`),
    end: new Date(`${formatDatePart(endDate || startDate)}T${endT}:00`),
  };
}

module.exports = {
  FULL_DAY_TYPES,
  fetchBreaksForDate,
  fetchBreaksForDoctor,
  getSlotBlockReason,
  isDateFullyBlocked,
  checkSlotBlocked,
  buildBreakDatetimes,
  slotOverlapsBreak,
};
