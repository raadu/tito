/** Milliseconds to add to the device clock to get server time (positive = device is behind). */
export function clockOffsetMs(serverNowUtc: string, deviceNowMs: number): number {
  return Date.parse(serverNowUtc) - deviceNowMs;
}

/** Whole seconds from an ISO UTC timestamp to `untilMs` (epoch milliseconds). Never negative. */
export function secondsBetween(fromUtc: string, untilMs: number): number {
  return Math.max(0, Math.floor((untilMs - Date.parse(fromUtc)) / 1000));
}

/** 12_725 -> "03:32:05". */
export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

/** 470 -> "7h 50m", 480 -> "8h", null -> "—". For averages and totals. */
export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** C# TimeOnly JSON "08:51:00" -> "08:51", null -> "—". */
export function formatTimeOfDay(time: string | null): string {
  return time === null ? '—' : time.slice(0, 5);
}

/** "2026-11-27" -> a local Date at midnight (what mat-calendar expects). */
export function parseDateOnly(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** A local Date -> "2026-11-27" (the JSON shape of C# DateOnly). */
export function formatDateOnly(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 22 -> "22nd", 3 -> "3rd", 11 -> "11th". */
function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

function monthName(date: Date): string {
  return date.toLocaleDateString('en-GB', { month: 'long' });
}

/** "2026-10-22" -> "22nd October" (adds the year if it isn't today's year). */
export function ordinalDate(isoDate: string, todayIso: string): string {
  const date = parseDateOnly(isoDate);
  const year = date.getFullYear() === parseDateOnly(todayIso).getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${ordinal(date.getDate())} ${monthName(date)}${year}`;
}

/** "1st – 22nd October", "22nd October – 4th November", "28th December 2025 – 3rd January". */
export function ordinalRange(fromIso: string, toIso: string, todayIso: string): string {
  const from = parseDateOnly(fromIso);
  const to = parseDateOnly(toIso);
  if (fromIso === toIso) return ordinalDate(fromIso, todayIso);
  const sameMonth = from.getFullYear() === to.getFullYear() && from.getMonth() === to.getMonth();
  const start = sameMonth ? ordinal(from.getDate()) : ordinalDate(fromIso, from.getFullYear() === to.getFullYear() ? toIso : todayIso);
  return `${start} – ${ordinalDate(toIso, todayIso)}`;
}
