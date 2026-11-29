import {
  clockOffsetMs,
  formatDateOnly,
  formatDuration,
  formatMinutes,
  formatTimeOfDay,
  ordinalDate,
  ordinalRange,
  parseDateOnly,
  secondsBetween,
} from './worked-time';

describe('worked-time', () => {
  it('formats seconds as HH:MM:SS', () => {
    expect(formatDuration(0)).toBe('00:00:00');
    expect(formatDuration(61)).toBe('00:01:01');
    expect(formatDuration(12_725)).toBe('03:32:05');
  });

  it('corrects a device clock that is 5 minutes slow', () => {
    const deviceNow = Date.parse('2026-11-27T09:55:00Z');
    const offset = clockOffsetMs('2026-11-27T10:00:00Z', deviceNow);

    // Timed in at 08:00 server time; the device shows 09:55, but 2h worked is correct.
    expect(secondsBetween('2026-11-27T08:00:00Z', deviceNow + offset)).toBe(7200);
  });

  it('never returns negative seconds', () => {
    expect(secondsBetween('2026-11-27T10:00:00Z', Date.parse('2026-11-27T09:00:00Z'))).toBe(0);
  });

  it('parses a DateOnly string as local midnight', () => {
    const d = parseDateOnly('2026-11-27');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 10, 27, 0]);
  });

  it('formats minute totals and times of day for display', () => {
    expect(formatMinutes(470)).toBe('7h 50m');
    expect(formatMinutes(480)).toBe('8h');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(null)).toBe('—');
    expect(formatTimeOfDay('08:51:00')).toBe('08:51');
    expect(formatTimeOfDay(null)).toBe('—');
  });

  it('round-trips a DateOnly string', () => {
    expect(formatDateOnly(parseDateOnly('2026-03-05'))).toBe('2026-03-05');
  });

  it('writes ordinal dates and ranges, adding the year only when needed', () => {
    expect(ordinalDate('2026-10-22', '2026-11-27')).toBe('22nd October');
    expect(ordinalDate('2026-10-01', '2026-11-27')).toBe('1st October');
    expect(ordinalDate('2026-10-13', '2026-11-27')).toBe('13th October');
    expect(ordinalDate('2025-12-03', '2026-01-05')).toBe('3rd December 2025');
    expect(ordinalRange('2026-10-01', '2026-10-22', '2026-11-27')).toBe('1st – 22nd October');
    expect(ordinalRange('2026-10-22', '2026-11-04', '2026-11-27')).toBe('22nd October – 4th November');
    expect(ordinalRange('2025-12-28', '2026-01-03', '2026-01-05')).toBe('28th December 2025 – 3rd January');
  });
});
