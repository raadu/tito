using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Tito.Core.Attendance;
using Tito.Core.Employees;
using Tito.Core.Stats;
using Tito.Infrastructure.Persistence;

namespace Tito.Api.Tests;

/// <summary>
/// GET /api/stats against a real SQL Server. Has its own factory (= its own empty database),
/// so other test classes' data can't change these totals.
/// </summary>
public sealed class StatsApiTests(TitoApiFactory factory) : IClassFixture<TitoApiFactory>, IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly HttpClient _client = factory.CreateClient(); // starts the API -> applies migrations

    private static DateTime Utc(int day, int hour, int minute) => new(2026, 11, day, hour, minute, 0, DateTimeKind.Utc);

    /// <summary>Seeds the week Mon 16 - Fri 20 Nov 2026 once (xUnit calls this before each test; we guard).</summary>
    public async Task InitializeAsync()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TitoDbContext>();
        if (db.Employees.Any())
            return;

        var abdul = new Employee("E-1001", "Abdul Basit", Utc(16, 7, 30));
        var karim = new Employee("E-1002", "Karim Uddin", Utc(18, 7, 55));

        AttendanceRecord Day(Employee e, int day, (int H, int M) timeIn, (int H, int M)? timeOut)
        {
            var record = new AttendanceRecord(e, new DateOnly(2026, 11, day), Utc(day, timeIn.H, timeIn.M), null);
            if (timeOut is { } o)
                record.TimeOut(Utc(day, o.H, o.M), null);
            return record;
        }

        db.AttendanceRecords.AddRange(
            Day(abdul, 16, (7, 30), (15, 30)),
            Day(abdul, 17, (8, 15), (16, 15)),  // 09:15 local: late
            Day(abdul, 19, (7, 45), (15, 15)),
            Day(abdul, 20, (7, 50), null),      // still working "now"
            Day(karim, 18, (7, 55), (16, 25)));
        await db.SaveChangesAsync();             // employees are saved too (reachable from the records)
    }

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Returns_summary_daily_and_employee_stats_for_a_week()
    {
        var report = await _client.GetFromJsonAsync<StatsReport>("/api/stats?from=2026-11-14&to=2026-11-20", Json);

        Assert.NotNull(report);
        Assert.Equal(5, report.Summary.PresentDays);
        Assert.Equal(3, report.Summary.AbsentDays);
        Assert.Equal(0.625, report.Summary.AttendanceRate);
        Assert.Equal(new TimeOnly(8, 51), report.Summary.AverageArrival);
        Assert.Equal(new TimeOnly(9, 0), report.Summary.LateAfter);
        Assert.Equal(7, report.Daily.Count);
        Assert.Equal(["Abdul Basit", "Karim Uddin"], report.Employees.Select(e => e.FullName));
        Assert.Equal(1410, report.Employees[0].TotalWorkedMinutes);
    }

    [Fact]
    public async Task Leaderboard_for_the_last_week()
    {
        var boards = await _client.GetFromJsonAsync<Leaderboards>("/api/stats/leaderboard?period=Week", Json);

        Assert.Equal((new DateOnly(2026, 11, 14), TitoApiFactory.Today), (boards!.From, boards.To));
        Assert.Equal("Abdul Basit", boards.MostPresent[0].FullName);
        Assert.Equal(("Karim Uddin", 2), (boards.MostAbsent[0].FullName, boards.MostAbsent[0].Value));
        Assert.Empty(boards.MostOvertime);                 // nobody worked more than 9 hours
        Assert.Equal(510, boards.LeastHours[0].Value);     // Karim: one 8h30 day
    }

    [Fact]
    public async Task Leaderboard_rejects_an_unknown_period()
    {
        var response = await _client.GetAsync("/api/stats/leaderboard?period=Decade");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Defaults_to_the_last_30_days_ending_today()
    {
        var report = await _client.GetFromJsonAsync<StatsReport>("/api/stats", Json);

        Assert.Equal(new DateOnly(2026, 10, 22), report!.Summary.From);
        Assert.Equal(TitoApiFactory.Today, report.Summary.To);
        Assert.Equal(30, report.Daily.Count);
    }

    [Theory]
    [InlineData("from=2026-11-20&to=2026-11-01", "'from' must be on or before 'to'.")]
    [InlineData("from=2025-01-01&to=2026-11-20", "A date range can cover at most 366 days.")]
    public async Task Invalid_range_returns_400_with_a_message(string query, string message)
    {
        var response = await _client.GetAsync($"/api/stats?{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(Json);
        Assert.Equal(message, problem!.Detail);
    }

    [Fact]
    public async Task Malformed_date_returns_400()
    {
        var response = await _client.GetAsync("/api/stats?from=yesterday");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
