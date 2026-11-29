using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Tito.Api.Configuration;
using Tito.Core.Common;
using Tito.Core.Stats;
using Tito.Infrastructure.Persistence;

namespace Tito.Api.Features.Stats;

/// <summary>Loads the rows for a date range and lets Core's AttendanceStatistics do the math.</summary>
public sealed class StatsService(TitoDbContext db, CompanyClock clock, IOptions<CompanyOptions> options)
{
    /// <summary>Used when the caller doesn't pass a range: the last 30 days, ending today.</summary>
    public const int DefaultDays = 30;

    public Task<StatsReport> GetReportAsync(DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        var end = to ?? clock.Today;
        var range = new DateRange(from ?? end.AddDays(-(DefaultDays - 1)), end); // throws 400 if invalid
        return GetReportAsync(range, ct);
    }

    /// <summary>Top-5 lists for the last week / month / 90 days / year.</summary>
    public async Task<Leaderboards> GetLeaderboardsAsync(LeaderboardPeriod period, CancellationToken ct)
    {
        var report = await GetReportAsync(LeaderboardRanking.RangeFor(period, clock.Today), ct);
        return LeaderboardRanking.Build(period, report);
    }

    private async Task<StatsReport> GetReportAsync(DateRange range, CancellationToken ct)
    {
        // Query 1 (SQL): every employee, only the columns we need.
        var employees = await db.Employees
            .AsNoTracking()
            .Select(e => new { e.Id, e.EmployeeCode, e.FullName, e.CreatedAtUtc })
            .ToListAsync(ct);

        // Query 2 (SQL): records in the range. Uses the WorkDate index.
        //   SELECT EmployeeId, WorkDate, TimeInUtc, TimeOutUtc FROM AttendanceRecords
        //   WHERE WorkDate >= @from AND WorkDate <= @to
        var entries = await db.AttendanceRecords
            .AsNoTracking()
            .Where(a => a.WorkDate >= range.From && a.WorkDate <= range.To)
            .Select(a => new StatsEntry(a.EmployeeId, a.WorkDate, a.TimeInUtc, a.TimeOutUtc))
            .ToListAsync(ct);

        // From here on it's in-memory C# (IEnumerable), because of the time zone conversion.
        var people = employees
            .Select(e => new StatsEmployee(e.Id, e.EmployeeCode, e.FullName, clock.ToCompanyDate(e.CreatedAtUtc)))
            .ToList();

        var company = options.Value;
        var rules = new StatsRules(company.LateAfter, (int)Math.Round(company.OvertimeAfterHours * 60));
        return AttendanceStatistics.Calculate(range, people, entries, clock, rules);
    }
}
