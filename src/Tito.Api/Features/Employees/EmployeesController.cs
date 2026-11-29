using Microsoft.AspNetCore.Mvc;
using Tito.Api.Features.Attendance;

namespace Tito.Api.Features.Employees;

/// <summary>Employee listings.</summary>
[ApiController]
[Route("api/employees")]
[Produces("application/json")]
public sealed class EmployeesController(AttendanceService service) : ControllerBase
{
    /// <summary>
    /// Every employee with their status (Absent / Working / Done / MissedTimeOut) on one day, for the /list board.
    /// </summary>
    /// <param name="date">The day to show, e.g. 2026-10-22. Defaults to today; future dates are rejected.</param>
    /// <param name="ct">Cancelled if the client disconnects.</param>
    [HttpGet("board")]
    [ProducesResponseType<BoardResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<BoardResponse>> GetBoard([FromQuery] DateOnly? date, CancellationToken ct) =>
        await service.GetBoardAsync(date, ct);
}
