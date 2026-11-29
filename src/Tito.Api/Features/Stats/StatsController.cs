using Microsoft.AspNetCore.Mvc;
using Tito.Core.Stats;

namespace Tito.Api.Features.Stats;

/// <summary>Attendance analytics for the /stats page.</summary>
[ApiController]
[Route("api/stats")]
[Produces("application/json")]
public sealed class StatsController(StatsService service) : ControllerBase
{
    /// <summary>Summary, per-day and per-employee statistics for a date range (inclusive).</summary>
    /// <param name="from">First day, e.g. 2026-11-01. Defaults to 29 days before <paramref name="to"/>.</param>
    /// <param name="to">Last day, e.g. 2026-11-30. Defaults to today (company time zone).</param>
    /// <param name="ct">Cancelled if the client disconnects.</param>
    [HttpGet]
    [ProducesResponseType<StatsReport>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<StatsReport>> Get(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct) =>
        await service.GetReportAsync(from, to, ct);

    /// <summary>Top-5 lists (most present, most absent, most overtime days, least hours) for a rolling period.</summary>
    /// <param name="period">Week (7 days), Month (30), Quarter (90) or Year (365), all ending today.</param>
    /// <param name="ct">Cancelled if the client disconnects.</param>
    [HttpGet("leaderboard")]
    [ProducesResponseType<Leaderboards>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<Leaderboards>> GetLeaderboard(
        [FromQuery] LeaderboardPeriod period = LeaderboardPeriod.Month, CancellationToken ct = default) =>
        await service.GetLeaderboardsAsync(period, ct);
}
