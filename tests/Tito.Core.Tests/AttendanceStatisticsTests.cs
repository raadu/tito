using Microsoft.Extensions.Time.Testing;
using Tito.Core.Common;
using Tito.Core.Stats;

namespace Tito.Core.Tests;

public sealed class AttendanceStatisticsTests
{
    // "Now" = Fri 20 Nov 2026, 08:00 UTC = 09:00 in Stockholm (UTC+1 in November).
    private static readonly CompanyClock Clock = new(
        new FakeTimeProvider(new DateTimeOffset(2026, 11, 20, 8, 0, 0, TimeSpan.Zero)),
        TimeZoneInfo.FindSystemTimeZoneById("Europe/Stockholm"));

    private static readonly TimeOnly LateAfter = new(9, 0);
    private static readonly StatsRules Rules = new(LateAfter, OvertimeAfterMinutes: 8 * 60 + 15); // > 8h15m
    private static readonly DateRange Week = new(new DateOnly(2026, 11, 14), new DateOnly(2026, 11, 20)); // Sat..Fri

    private const int Abdul = 1, Karim = 2;

    private static readonly StatsEmployee[] Employees =
    [
        new(Abdul, "E-1001", "Abdul Basit", FirstDay: new DateOnly(2026, 11, 16)), // Monday
        new(Karim, "E-1002", "Karim Uddin", FirstDay: new DateOnly(2026, 11, 18)), // Wednesday
    ];

    // Times are UTC; local = UTC + 1h.
    private static StatsEntry Entry(int employee, int day, string inUtc, string? outUtc) =>
        new(employee,
            new DateOnly(2026, 11, day),
            DateTime.Parse($"2026-11-{day:00}T{inUtc}:00Z").ToUniversalTime(),
            outUtc is null ? null : DateTime.Parse($"2026-11-{day:00}T{outUtc}:00Z").ToUniversalTime());

    private static readonly StatsEntry[] Entries =
    [
        Entry(Abdul, 16, "07:30", "15:30"), // 08:30 local, 8h
        Entry(Abdul, 17, "08:15", "16:15"), // 09:15 local -> late, 8h
        //        Abdul is absent on Wed 18
        Entry(Abdul, 19, "07:45", "15:15"), // 08:45 local, 7h30
        Entry(Abdul, 20, "07:50", null),    // 08:50 local, still working (not counted in hours)
        Entry(Karim, 18, "07:55", "16:25"), // 08:55 local, 8h30
        //        Karim is absent on Thu 19 and (so far) Fri 20
    ];

    private static StatsReport Report() =>
        AttendanceStatistics.Calculate(Week, Employees, Entries, Clock, Rules);

    [Fact]
    public void Daily_counts_present_absent_and_late_and_ignores_weekends()
    {
        var daily = Report().Daily.ToDictionary(d => d.Date.Day);

        Assert.Equal(7, daily.Count);
        Assert.False(daily[14].IsWorkday);
        Assert.Equal((0, 0), (daily[14].Present, daily[14].Absent));   // Saturday: nobody expected
        Assert.Equal((1, 0), (daily[16].Present, daily[16].Absent));   // Karim hadn't started yet
        Assert.Equal(1, daily[17].Late);
        Assert.Equal((1, 1), (daily[18].Present, daily[18].Absent));   // Karim in, Abdul missing
        Assert.Equal(480, daily[16].AverageWorkedMinutes);
        Assert.Null(daily[20].AverageWorkedMinutes);                   // only an open record today
    }

    [Fact]
    public void Per_employee_totals_only_count_finished_days()
    {
        var abdul = Report().Employees.Single(e => e.EmployeeCode == "E-1001");

        Assert.Equal(4, abdul.DaysPresent);
        Assert.Equal(1, abdul.DaysAbsent);
        Assert.Equal(480 + 480 + 450, abdul.TotalWorkedMinutes);
        Assert.Equal(470, abdul.AverageWorkedMinutes);
        Assert.Equal(new TimeOnly(8, 50), abdul.AverageArrival);       // avg of 08:30, 09:15, 08:45, 08:50
        Assert.Equal(1, abdul.LateArrivals);
    }

    [Fact]
    public void People_are_not_absent_before_their_first_day()
    {
        var karim = Report().Employees.Single(e => e.EmployeeCode == "E-1002");

        Assert.Equal(1, karim.DaysPresent);
        Assert.Equal(2, karim.DaysAbsent);                             // Thu + Fri, not Mon/Tue
    }

    [Fact]
    public void Summary_rolls_everything_up()
    {
        var summary = Report().Summary;

        Assert.Equal(2, summary.Employees);
        Assert.Equal(5, summary.Workdays);
        Assert.Equal(5, summary.PresentDays);
        Assert.Equal(3, summary.AbsentDays);
        Assert.Equal(0.625, summary.AttendanceRate);                   // 5 of 8 expected person-days
        Assert.Equal(480, summary.AverageWorkedMinutes);               // (480+480+450+510) / 4
        Assert.Equal(new TimeOnly(8, 51), summary.AverageArrival);
        Assert.Equal(1, summary.LateArrivals);
    }

    [Fact]
    public void Open_records_count_as_missed_time_outs_only_after_their_day()
    {
        // Abdul's open record is today (still working). Add one Karim forgot on Thursday.
        var entries = Entries.Append(Entry(Karim, 19, "07:50", null)).ToArray();
        var report = AttendanceStatistics.Calculate(Week, Employees, entries, Clock, Rules);

        Assert.Equal(1, report.Summary.MissedTimeOuts);
        Assert.Equal(1, report.Daily.Single(d => d.Date.Day == 19).MissedTimeOuts);
        Assert.Equal(0, report.Daily.Single(d => d.Date.Day == 20).MissedTimeOuts);   // today: still working
        Assert.Equal(1, report.Employees.Single(e => e.EmployeeCode == "E-1002").MissedTimeOuts);
        Assert.Equal(0, Report().Summary.MissedTimeOuts);
    }

    [Fact]
    public void Arrivals_are_grouped_into_30_minute_slots()
    {
        // Local arrivals: 08:30, 09:15, 08:45, 08:50, 08:55
        var arrivals = Report().Arrivals.Select(b => (b.From.ToString("HH:mm"), b.Count, b.IsLate));

        Assert.Equal([("08:30", 4, false), ("09:00", 1, true)], arrivals);
    }

    [Fact]
    public void Overtime_days_are_finished_days_longer_than_the_rule()
    {
        var report = Report();

        Assert.Equal(0, report.Employees.Single(e => e.EmployeeCode == "E-1001").OvertimeDays);   // 8h, 8h, 7h30
        Assert.Equal(1, report.Employees.Single(e => e.EmployeeCode == "E-1002").OvertimeDays);   // 8h30 > 8h15
    }

    [Fact]
    public void Leaderboards_rank_top_five_and_skip_zeros_except_for_least_hours()
    {
        var boards = LeaderboardRanking.Build(LeaderboardPeriod.Week, Report());

        Assert.Equal([("Abdul Basit", 4), ("Karim Uddin", 1)], boards.MostPresent.Select(e => (e.FullName, e.Value)));
        Assert.Equal([("Karim Uddin", 2), ("Abdul Basit", 1)], boards.MostAbsent.Select(e => (e.FullName, e.Value)));
        Assert.Equal([("Karim Uddin", 1)], boards.MostOvertime.Select(e => (e.FullName, e.Value)));     // Abdul has 0: left out
        Assert.Equal([("Karim Uddin", 510), ("Abdul Basit", 1410)], boards.LeastHours.Select(e => (e.FullName, e.Value)));
    }

    [Theory]
    [InlineData(LeaderboardPeriod.Week, "2026-11-14")]
    [InlineData(LeaderboardPeriod.Year, "2025-11-21")]
    public void Leaderboard_periods_are_rolling_windows_ending_today(LeaderboardPeriod period, string from)
    {
        var range = LeaderboardRanking.RangeFor(period, new DateOnly(2026, 11, 20));

        Assert.Equal((DateOnly.Parse(from), new DateOnly(2026, 11, 20)), (range.From, range.To));
    }

    [Fact]
    public void Empty_data_gives_nulls_not_zeros()
    {
        var summary = AttendanceStatistics.Calculate(Week, [], [], Clock, Rules).Summary;

        Assert.Null(summary.AttendanceRate);
        Assert.Null(summary.AverageWorkedMinutes);
        Assert.Null(summary.AverageArrival);
    }

    [Theory]
    [InlineData("2026-11-20", "2026-11-19")]   // backwards
    [InlineData("2026-01-01", "2027-01-02")]   // 367 days
    public void Invalid_ranges_are_rejected(string from, string to)
    {
        var ex = Assert.Throws<DomainException>(() => new DateRange(DateOnly.Parse(from), DateOnly.Parse(to)));
        Assert.Equal(DomainError.Validation, ex.Error);
    }
}
