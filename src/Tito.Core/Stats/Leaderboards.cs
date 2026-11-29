namespace Tito.Core.Stats;

/// <summary>Rolling windows ending today, for the /stats leaderboards.</summary>
public enum LeaderboardPeriod
{
    Week,      // last 7 days
    Month,     // last 30 days
    Quarter,   // last 90 days
    Year,      // last 365 days
}

/// <summary>One person on a leaderboard. <c>Value</c> is days, or minutes for <c>LeastHours</c>.</summary>
public sealed record LeaderboardEntry(string EmployeeCode, string FullName, int Value);

/// <summary>The four top-5 lists for one period.</summary>
public sealed record Leaderboards(
    LeaderboardPeriod Period,
    DateOnly From,
    DateOnly To,
    IReadOnlyList<LeaderboardEntry> MostPresent,    // Value = days present
    IReadOnlyList<LeaderboardEntry> MostAbsent,     // Value = days absent
    IReadOnlyList<LeaderboardEntry> MostOvertime,   // Value = overtime days
    IReadOnlyList<LeaderboardEntry> LeastHours);    // Value = total minutes worked (finished days)

/// <summary>Ranks the per-employee stats of a report into leaderboards.</summary>
public static class LeaderboardRanking
{
    public const int Size = 5;

    public static int Days(LeaderboardPeriod period) => period switch
    {
        LeaderboardPeriod.Week => 7,
        LeaderboardPeriod.Month => 30,
        LeaderboardPeriod.Quarter => 90,
        LeaderboardPeriod.Year => 365,
        _ => throw new ArgumentOutOfRangeException(nameof(period)),
    };

    /// <summary>The window for a period: the last N days, ending today.</summary>
    public static DateRange RangeFor(LeaderboardPeriod period, DateOnly today) =>
        new(today.AddDays(-(Days(period) - 1)), today);

    public static Leaderboards Build(LeaderboardPeriod period, StatsReport report)
    {
        var people = report.Employees;
        return new Leaderboards(
            period,
            report.Summary.From,
            report.Summary.To,
            MostPresent: Top(people, e => e.DaysPresent),
            MostAbsent: Top(people, e => e.DaysAbsent),
            MostOvertime: Top(people, e => e.OvertimeDays),
            // Everyone employed in the period counts here, including 0 hours (e.g. no-shows, new hires).
            LeastHours: people
                .OrderBy(e => e.TotalWorkedMinutes)
                .ThenBy(e => e.FullName, StringComparer.OrdinalIgnoreCase)
                .Take(Size)
                .Select(e => new LeaderboardEntry(e.EmployeeCode, e.FullName, e.TotalWorkedMinutes))
                .ToList());
    }

    /// <summary>Highest values first; people with 0 aren't "top" of anything, so they're left out. Ties: by name.</summary>
    private static List<LeaderboardEntry> Top(IEnumerable<EmployeeStats> people, Func<EmployeeStats, int> value) =>
        people
            .Where(e => value(e) > 0)
            .OrderByDescending(value)
            .ThenBy(e => e.FullName, StringComparer.OrdinalIgnoreCase)
            .Take(Size)
            .Select(e => new LeaderboardEntry(e.EmployeeCode, e.FullName, value(e)))
            .ToList();
}
