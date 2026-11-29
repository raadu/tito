import { LeaderboardPeriod, Leaderboards, StatsReport } from '../app/api/api-client';

/** A small report: Mon 16 - Fri 20 Nov 2026, two employees (mirrors the C# StatsApiTests data). */
export function makeReport(): StatsReport {
  return {
    summary: {
      from: '2026-11-14',
      to: '2026-11-20',
      employees: 2,
      workdays: 5,
      presentDays: 5,
      absentDays: 3,
      attendanceRate: 0.625,
      averageWorkedMinutes: 480,
      averageArrival: '08:51:00',
      lateArrivals: 1,
      missedTimeOuts: 1,
      lateAfter: '09:00:00',
    },
    daily: [
      { date: '2026-11-14', isWorkday: false, present: 0, absent: 0, late: 0, missedTimeOuts: 0, averageWorkedMinutes: null },
      { date: '2026-11-15', isWorkday: false, present: 0, absent: 0, late: 0, missedTimeOuts: 0, averageWorkedMinutes: null },
      { date: '2026-11-16', isWorkday: true, present: 1, absent: 0, late: 0, missedTimeOuts: 0, averageWorkedMinutes: 480 },
      { date: '2026-11-17', isWorkday: true, present: 1, absent: 0, late: 1, missedTimeOuts: 0, averageWorkedMinutes: 480 },
      { date: '2026-11-18', isWorkday: true, present: 1, absent: 1, late: 0, missedTimeOuts: 0, averageWorkedMinutes: 510 },
      { date: '2026-11-19', isWorkday: true, present: 1, absent: 1, late: 0, missedTimeOuts: 1, averageWorkedMinutes: 450 },
      { date: '2026-11-20', isWorkday: true, present: 1, absent: 1, late: 0, missedTimeOuts: 0, averageWorkedMinutes: null },
    ],
    employees: [
      {
        employeeCode: 'E-1001',
        fullName: 'Abdul Basit',
        daysPresent: 4,
        daysAbsent: 1,
        totalWorkedMinutes: 1410,
        averageWorkedMinutes: 470,
        averageArrival: '08:50:00',
        lateArrivals: 1,
        missedTimeOuts: 1,
        overtimeDays: 0,
      },
      {
        employeeCode: 'E-1002',
        fullName: 'Karim Uddin',
        daysPresent: 1,
        daysAbsent: 2,
        totalWorkedMinutes: 510,
        averageWorkedMinutes: 510,
        averageArrival: '08:55:00',
        lateArrivals: 0,
        missedTimeOuts: 0,
        overtimeDays: 1,
      },
    ],
    arrivals: [
      { from: '08:30:00', count: 4, isLate: false },
      { from: '09:00:00', count: 1, isLate: true },
    ],
  };
}

/** Leaderboards for the same week. */
export function makeLeaderboards(period = LeaderboardPeriod.Month): Leaderboards {
  return {
    period,
    from: '2026-10-22',
    to: '2026-11-20',
    mostPresent: [
      { employeeCode: 'E-1001', fullName: 'Abdul Basit', value: 4 },
      { employeeCode: 'E-1002', fullName: 'Karim Uddin', value: 1 },
    ],
    mostAbsent: [
      { employeeCode: 'E-1002', fullName: 'Karim Uddin', value: 2 },
      { employeeCode: 'E-1001', fullName: 'Abdul Basit', value: 1 },
    ],
    mostOvertime: [],
    leastHours: [
      { employeeCode: 'E-1002', fullName: 'Karim Uddin', value: 510 },
      { employeeCode: 'E-1001', fullName: 'Abdul Basit', value: 1410 },
    ],
  };
}
