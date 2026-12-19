// Time helpers for /synthese: parse what the user typed into an instant, and format instants in the
// configured time zone. Pure (the clock and the zone are parameters) so they can be tested exactly.

export const DEFAULT_TIME_ZONE = 'Europe/Paris';

export const getTimeZone = () => process.env.TIME_ZONE || DEFAULT_TIME_ZONE;

export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('fr-FR', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map();

function formatterFor(timeZone) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

// Calendar fields of an instant (epoch ms) as seen in `timeZone`.
function zoneParts(ms, timeZone) {
  const fields = {};
  for (const { type, value } of formatterFor(timeZone).formatToParts(new Date(ms))) {
    if (type !== 'literal') fields[type] = Number(value);
  }
  return fields;
}

// How far the zone is ahead of UTC at that instant, in ms.
function zoneOffset(ms, timeZone) {
  const p = zoneParts(ms, timeZone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

// Instant (epoch ms) at which the wall clock of `timeZone` shows the given date and time. The offset is
// computed twice because the first guess can fall on the other side of a daylight-saving change.
function zonedTimeToUtc({ year, month, day, hour, minute }, timeZone) {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const guess = wall - zoneOffset(wall, timeZone);
  return wall - zoneOffset(guess, timeZone);
}

const pad = (n) => String(n).padStart(2, '0');

export function formatClock(ms, timeZone) {
  const p = zoneParts(ms, timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function dayKey(ms, timeZone) {
  const p = zoneParts(ms, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

// "19/12 14:30"
export function formatDateTime(ms, timeZone) {
  const p = zoneParts(ms, timeZone);
  return `${pad(p.day)}/${pad(p.month)} ${pad(p.hour)}:${pad(p.minute)}`;
}

const MINUTE = 60_000;
const MAX_RELATIVE_MS = 366 * 24 * 60 * MINUTE;

// A relative offset always ends with a unit letter: "2h", "45m", "1j", "1j2h", "1h30m". Without a unit
// at the end it is a clock time ("1h30" is 01:30), which is how French speakers write it.
const RELATIVE = /^(?:(\d+)\s*[jd])?\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?$/;
// Optional date (2026-12-19, 19/12 or 19/12/2026), then a clock time (14:30 or 14h30).
const ABSOLUTE = /^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?)?\s*(\d{1,2})[:h](\d{2})$/;

// Returns { ok: true, date } or { ok: false, reason } with reason "format" (not understood),
// "invalid" (a date or time that does not exist) or "future".
//  - "14:30" / "14h30": today, or yesterday when that time has not happened yet today;
//  - "19/12 14:30": this year, or last year when still in the future; a year or ISO date is taken as is;
//  - "2h", "45m", "1j", "1j2h": that long ago.
export function parseSince(input, { now = new Date(), timeZone = DEFAULT_TIME_ZONE } = {}) {
  const text = String(input).trim().toLowerCase();
  const nowMs = now.getTime();

  const relative = text.match(RELATIVE);
  if (text && relative && /[a-z]$/.test(text)) {
    const [, days = 0, hours = 0, minutes = 0] = relative;
    const offset = ((Number(days) * 24 + Number(hours)) * 60 + Number(minutes)) * MINUTE;
    if (!Number.isFinite(offset) || offset > MAX_RELATIVE_MS) return { ok: false, reason: 'format' };
    return { ok: true, date: new Date(nowMs - offset) };
  }

  const absolute = text.match(ABSOLUTE);
  if (!absolute) return { ok: false, reason: 'format' };

  const [, isoYear, isoMonth, isoDay, frDay, frMonth, frYear, hourText, minuteText] = absolute;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (hour > 23 || minute > 59) return { ok: false, reason: 'invalid' };

  const today = zoneParts(nowMs, timeZone);
  const hasDate = isoYear !== undefined || frDay !== undefined;
  const yearGiven = isoYear !== undefined || frYear !== undefined;
  let fields = {
    year: Number(isoYear ?? frYear ?? today.year),
    month: Number(isoMonth ?? frMonth ?? today.month),
    day: Number(isoDay ?? frDay ?? today.day),
    hour,
    minute,
  };
  if (!existsOnCalendar(fields)) return { ok: false, reason: 'invalid' };

  let utc = zonedTimeToUtc(fields, timeZone);
  if (utc > nowMs) {
    if (!hasDate) {
      const yesterday = new Date(Date.UTC(fields.year, fields.month - 1, fields.day - 1));
      fields = {
        ...fields,
        year: yesterday.getUTCFullYear(),
        month: yesterday.getUTCMonth() + 1,
        day: yesterday.getUTCDate(),
      };
    } else if (!yearGiven) {
      fields = { ...fields, year: fields.year - 1 };
      if (!existsOnCalendar(fields)) return { ok: false, reason: 'invalid' };
    } else {
      return { ok: false, reason: 'future' };
    }
    utc = zonedTimeToUtc(fields, timeZone);
  }
  return { ok: true, date: new Date(utc) };
}

function existsOnCalendar({ year, month, day }) {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

// "samedi 19 décembre 2026 à 19:44 (Europe/Paris)": the current date and time as given to the model.
export function formatFullDate(date, timeZone) {
  const text = new Intl.DateTimeFormat('fr-FR', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${text} (${timeZone})`;
}
