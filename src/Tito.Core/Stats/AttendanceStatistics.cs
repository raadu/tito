using Tito.Core.Common;

namespace Tito.Core.Stats;

/// <summary>
/// Turns raw attendance rows into the numbers shown on /stats. Pure in-memory math (no database),
/// because arrival times must be converted to the company's time zone first.
///
/// Rules:
///  - A person is "expected" on a Mon-Fri day from their first day up to today. Absent = expected, no record.
///  - Worked time counts only finished days (Time Out recorded).
///  - Late = company-local arrival time after <c>lateAfter</c>.
///  - Missed time-out = a record without Time Out on a day before today ("forgot to check out").
///  - Overtime day = a finished day longer than <c>OvertimeAfterMinutes</c>.
/// </summary>
public static class AttendanceStatistics
{
    public static StatsReport Calculate(
        DateRange range,
        IReadOnlyList<StatsEmployee> employees,
        IReadOnlyList<StatsEntry> entries,
        CompanyClock clock,
        StatsRules rules)
    {
        var lateAfter = rules.LateAfter;
        var today = clock.Today;
        var days = range.EachDay().ToList();
        var people = employees.Where(e => e.FirstDay <= range.To).ToList(); // ignore people who joined later

        // Work out each record's facts once: local arrival, late or not, minutes worked.
        var facts = entries
            .Where(e => e.WorkDate >= range.From && e.WorkDate <= range.To)
            .Select(e =>
            {
                var arrival = TimeOnly.FromDateTime(clock.ToCompanyTime(e.TimeInUtc));
                int? worked = e.TimeOutUtc is { } timeOut ? WholeMinutes(timeOut - e.TimeInUtc) : null;
                var missed = e.TimeOutUtc is null && e.WorkDate < today;
                var overtime = worked > rules.OvertimeAfterMinutes;
                return new Fact(e.EmployeeId, e.WorkDate, arrival, arrival > lateAfter, worked, missed, overtime);
            })
            .ToList();

        // "Who was here on day X?" as a set of (employee, day) pairs: O(1) lookups below.
        var attended = facts.Select(f => (f.EmployeeId, f.WorkDate)).ToHashSet();

        bool IsExpected(StatsEmployee person, DateOnly day) =>
            WorkWeek.IsWorkday(day) && day <= today && day >= person.FirstDay;

        // ---- Per day ----
        var factsByDay = facts.ToLookup(f => f.WorkDate);
        var daily = days
            .Select(day =>
            {
                var present = factsByDay[day].ToList();
                var absent = people.Count(p => IsExpected(p, day) && !attended.Contains((p.Id, day)));
                return new DailyStats(
                    day,
                    WorkWeek.IsWorkday(day),
                    present.Count,
                    absent,
                    present.Count(f => f.IsLate),
                    present.Count(f => f.IsMissed),
                    AverageOrNull(present.Select(f => f.WorkedMinutes)));
            })
            .ToList();

        // ---- Per employee ----
        var factsByEmployee = facts.ToLookup(f => f.EmployeeId);
        var perEmployee = people
            .Select(person =>
            {
                var mine = factsByEmployee[person.Id].ToList();
                var finished = mine.Where(f => f.WorkedMinutes is not null).Select(f => f.WorkedMinutes!.Value).ToList();
                return new EmployeeStats(
                    person.EmployeeCode,
                    person.FullName,
                    DaysPresent: mine.Count,
                    DaysAbsent: days.Count(day => IsExpected(person, day) && !attended.Contains((person.Id, day))),
                    TotalWorkedMinutes: finished.Sum(),
                    AverageWorkedMinutes: AverageOrNull(finished.Select(m => (int?)m)),
                    AverageArrival: AverageTime(mine.Select(f => f.Arrival)),
                    LateArrivals: mine.Count(f => f.IsLate),
                    MissedTimeOuts: mine.Count(f => f.IsMissed),
                    OvertimeDays: mine.Count(f => f.IsOvertime));
            })
            .OrderBy(e => e.FullName, StringComparer.OrdinalIgnoreCase)
            .ToList();

        // ---- Whole range ----
        var absentDays = daily.Sum(d => d.Absent);
        var expectedDays = people.Sum(p => days.Count(day => IsExpected(p, day)));
        var summary = new StatsSummary(
            range.From,
            range.To,
            Employees: people.Count,
            Workdays: days.Count(day => WorkWeek.IsWorkday(day) && day <= today),
            PresentDays: facts.Count,
            AbsentDays: absentDays,
            AttendanceRate: expectedDays == 0 ? null : Math.Round((double)(expectedDays - absentDays) / expectedDays, 3),
            AverageWorkedMinutes: AverageOrNull(facts.Select(f => f.WorkedMinutes)),
            AverageArrival: AverageTime(facts.Select(f => f.Arrival)),
            LateArrivals: facts.Count(f => f.IsLate),
            MissedTimeOuts: facts.Count(f => f.IsMissed),
            LateAfter: lateAfter);

        return new StatsReport(summary, daily, perEmployee, ArrivalBuckets(facts, lateAfter));
    }

    public const int BucketMinutes = 30;

    /// <summary>Arrivals per 30-minute slot, from the earliest to the latest slot used (empty slots included).</summary>
    private static List<ArrivalBucket> ArrivalBuckets(List<Fact> facts, TimeOnly lateAfter)
    {
        if (facts.Count == 0)
            return [];

        // GroupBy: slot number (0 = 00:00-00:29, 17 = 08:30-08:59, ...) -> how many arrivals.
        var counts = facts
            .GroupBy(f => (f.Arrival.Hour * 60 + f.Arrival.Minute) / BucketMinutes)
            .ToDictionary(g => g.Key, g => g.Count());

        return Enumerable.Range(counts.Keys.Min(), counts.Keys.Max() - counts.Keys.Min() + 1)
            .Select(slot =>
            {
                var from = new TimeOnly(0, 0).AddMinutes(slot * BucketMinutes);
                return new ArrivalBucket(from, counts.GetValueOrDefault(slot), IsLate: from >= lateAfter);
            })
            .ToList();
    }

    /// <summary>Pre-computed facts about one attendance record.</summary>
    private readonly record struct Fact(
        int EmployeeId, DateOnly WorkDate, TimeOnly Arrival, bool IsLate, int? WorkedMinutes, bool IsMissed, bool IsOvertime);

    private static int WholeMinutes(TimeSpan span) => span <= TimeSpan.Zero ? 0 : (int)span.TotalMinutes;

    /// <summary>Rounded average of the values that exist; null when there are none.</summary>
    private static int? AverageOrNull(IEnumerable<int?> values)
    {
        var present = values.OfType<int>().ToList(); // OfType<int> drops the nulls
        return present.Count == 0 ? null : (int)Math.Round(present.Average());
    }

    /// <summary>Average time of day, e.g. 08:30 and 09:10 -> 08:50. Null when there are no times.</summary>
    private static TimeOnly? AverageTime(IEnumerable<TimeOnly> times)
    {
        var minutes = AverageOrNull(times.Select(t => (int?)(t.Hour * 60 + t.Minute)));
        return minutes is null ? null : new TimeOnly(minutes.Value / 60, minutes.Value % 60);
    }
}
