namespace Tito.Core.Stats;

// ---------- Inputs: the minimum data the calculation needs (loaded by the API in one query each) ----------

/// <summary>Company rules the numbers depend on (from configuration).</summary>
/// <param name="LateAfter">Arriving after this local time is late.</param>
/// <param name="OvertimeAfterMinutes">A finished day longer than this is an overtime day.</param>
public sealed record StatsRules(TimeOnly LateAfter, int OvertimeAfterMinutes);

/// <summary>An employee and the first company-local day they could be expected at work.</summary>
public sealed record StatsEmployee(int Id, string EmployeeCode, string FullName, DateOnly FirstDay);

/// <summary>One attendance record. TimeOutUtc is null if the person never timed out that day.</summary>
public sealed record StatsEntry(int EmployeeId, DateOnly WorkDate, DateTime TimeInUtc, DateTime? TimeOutUtc);

// ---------- Outputs: returned by GET /api/stats as JSON ----------

/// <summary>Everything the /stats page shows for one date range.</summary>
public sealed record StatsReport(
    StatsSummary Summary,
    IReadOnlyList<DailyStats> Daily,
    IReadOnlyList<EmployeeStats> Employees,
    IReadOnlyList<ArrivalBucket> Arrivals);

/// <summary>How many arrivals fell in a 30-minute slot starting at <c>From</c> (company-local time).</summary>
public sealed record ArrivalBucket(TimeOnly From, int Count, bool IsLate);

/// <summary>Totals for the whole range (the cards at the top of /stats).</summary>
public sealed record StatsSummary(
    DateOnly From,
    DateOnly To,
    int Employees,                 // people who existed by the end of the range
    int Workdays,                  // Mon-Fri days in the range, up to today
    int PresentDays,               // attendance records in the range
    int AbsentDays,                // expected-but-missing person-days
    double? AttendanceRate,        // 0..1 share of expected person-days attended; null if none expected
    int? AverageWorkedMinutes,     // per finished day; null if no finished days
    TimeOnly? AverageArrival,      // company-local time; null if nobody came
    int LateArrivals,
    int MissedTimeOuts,            // past days timed in but never timed out ("forgot to check out")
    TimeOnly LateAfter);           // the rule used for "late", echoed for display

/// <summary>One day (a bar in the daily chart).</summary>
public sealed record DailyStats(
    DateOnly Date,
    bool IsWorkday,
    int Present,
    int Absent,
    int Late,
    int MissedTimeOuts,
    int? AverageWorkedMinutes);

/// <summary>One row in the per-employee table.</summary>
public sealed record EmployeeStats(
    string EmployeeCode,
    string FullName,
    int DaysPresent,
    int DaysAbsent,
    int TotalWorkedMinutes,
    int? AverageWorkedMinutes,
    TimeOnly? AverageArrival,
    int LateArrivals,
    int MissedTimeOuts,
    int OvertimeDays);             // finished days longer than StatsRules.OvertimeAfterMinutes
