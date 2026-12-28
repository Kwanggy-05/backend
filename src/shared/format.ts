// ----------------------------------------------------------------------
// Formatters
// ----------------------------------------------------------------------

function dateParts(value: Date | string | null | undefined) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    day: map.day,
    month: map.month,
    year: Number(map.year) + 543,
    hour: map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function formatBuddhistFull(value: Date | string | null | undefined) {
  const p = dateParts(value);
  if (!p) return null;
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

export function formatBuddhistShort(value: Date | string | null | undefined) {
  const p = dateParts(value);
  if (!p) return null;
  return `${Number(p.day)}/${Number(p.month)}/${String(p.year).slice(-2)} ${p.hour}:${p.minute}`;
}

export function formatBuddhistMinutes(value: Date | string | null | undefined) {
  const p = dateParts(value);
  if (!p) return null;
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

export function formatDateParts(value: Date | string | null | undefined) {
  const p = dateParts(value);
  if (!p) return { date: '-', time: '-' };
  return { date: `${p.day}/${p.month}/${p.year}`, time: `${p.hour}:${p.minute}:${p.second}` };
}

export function formatDurationText(hoursValue: number) {
  // Rounded to what is shown first, so 47.98 hours reads as 2 days, not 1 day 24 hours.
  const hours = Math.round((Number(hoursValue) || 0) * 10) / 10;
  const days = Math.floor(hours / 24);
  const remaining = Math.round((hours - days * 24) * 10) / 10;
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  if (days > 0) return `${days} วัน ${fmt(remaining)} ชม.`;
  return `${fmt(hours)} ชม.`;
}

/** Reads a date-time field from the frontend, which is always Thai time. */
export function parseLocalDateTime(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return new Date();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}:00+07:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}+07:00`);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

/** Today's date in Thailand, as YYYY-MM-DD. */
export const bangkokToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
