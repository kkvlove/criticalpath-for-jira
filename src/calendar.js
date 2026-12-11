// Working-day calendar (Mon-Fri). CPM durations are working days;
// this module converts day offsets to real dates, skipping weekends.
// Pure functions, UTC-based to avoid timezone drift.

const DAY = 86400000;

export function parseIso(iso) {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toIso(d) {
  return d.toISOString().slice(0, 10);
}

export function isWorkingDay(d) {
  const day = d.getUTCDay();
  return day !== 0 && day !== 6;
}

// Roll a date forward to the next working day (itself if already one).
export function rollToWorkingDay(d) {
  const out = new Date(d.getTime());
  while (!isWorkingDay(out)) out.setTime(out.getTime() + DAY);
  return out;
}

// Date that is n working days after anchor (anchor counts as day 0 and is
// rolled to a working day first). n may be 0.
export function addWorkingDays(anchorIso, n) {
  const anchor = parseIso(anchorIso);
  if (!anchor) return null;
  let d = rollToWorkingDay(anchor);
  let remaining = Math.max(0, Math.round(n) || 0);
  while (remaining > 0) {
    d = new Date(d.getTime() + DAY);
    if (isWorkingDay(d)) remaining -= 1;
  }
  return toIso(d);
}

// Working days from a to b inclusive of b, exclusive of a (b<=a => 0).
export function workingDaysBetween(aIso, bIso) {
  const a = parseIso(aIso);
  const b = parseIso(bIso);
  if (!a || !b || b <= a) return 0;
  let count = 0;
  let d = new Date(a.getTime());
  while (d < b) {
    d = new Date(d.getTime() + DAY);
    if (isWorkingDay(d)) count += 1;
  }
  return count;
}

// Calendar-day span between two ISO dates (b - a).
export function calendarDaysBetween(aIso, bIso) {
  const a = parseIso(aIso);
  const b = parseIso(bIso);
  if (!a || !b) return null;
  return Math.round((b - a) / DAY);
}

// Start/finish dates for a CPM task: starts at working-day offset es,
// finishes at the end of working-day offset ef-1.
export function taskDates(anchorIso, es, ef) {
  if (!anchorIso) return { startDate: null, finishDate: null };
  return {
    startDate: addWorkingDays(anchorIso, es),
    finishDate: addWorkingDays(anchorIso, Math.max(es, ef - 1)),
  };
}
