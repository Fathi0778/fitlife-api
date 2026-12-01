/**
 * Date helpers that match the mobile app.
 * The app stores a "dateKey" such as "2026-12-01" (the user's local day)
 * plus timestamps. The server may run in another time zone (UTC on most
 * hosts), so local times are built with the app's UTC offset.
 */

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const OFFSET_PATTERN = /^[+-]([01]\d|2[0-3]):([0-5]\d)$/;

function utcOffset() {
  const offset = process.env.APP_UTC_OFFSET || '+05:30';
  return OFFSET_PATTERN.test(offset) ? offset : '+05:30';
}

/** True for a real calendar date in yyyy-MM-dd format. */
function isDateKey(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function isTime(value) {
  return typeof value === 'string' && TIME_PATTERN.test(value);
}

/** "2026-12-01" + "21:30" → the exact moment in the app's time zone. */
function toLocalDate(dateKey, time = '00:00') {
  return new Date(`${dateKey}T${time}:00${utcOffset()}`);
}

/** Adds days to a dateKey: addDays("2026-12-01", -1) → "2026-11-30". */
function addDays(dateKey, days) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Today's dateKey in the app's time zone. */
function todayKey(now = new Date()) {
  const offset = utcOffset();
  const sign = offset[0] === '-' ? -1 : 1;
  const [h, min] = offset.slice(1).split(':').map(Number);
  const local = new Date(now.getTime() + sign * (h * 60 + min) * 60000);
  return local.toISOString().slice(0, 10);
}

/** Monday of the week containing dateKey (weeks start on Monday, like the app). */
function startOfWeek(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const daysSinceMonday = (weekday + 6) % 7;
  return addDays(dateKey, -daysSinceMonday);
}

module.exports = {
  isDateKey,
  isTime,
  toLocalDate,
  addDays,
  todayKey,
  startOfWeek,
};
