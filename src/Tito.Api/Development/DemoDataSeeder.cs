using Microsoft.EntityFrameworkCore;
using Tito.Core.Attendance;
using Tito.Core.Common;
using Tito.Core.Employees;
using Tito.Core.Stats;
using Tito.Infrastructure.Persistence;

namespace Tito.Api.Development;

/// <summary>What one run of the seeder created.</summary>
public sealed record SeedResult(int Employees, int Records, int OpenRecords, DateOnly From, DateOnly To);

/// <summary>
/// DEVELOPMENT ONLY. Creates 20 demo employees ("EMP-001".."EMP-020") with realistic, varied
/// attendance from 1 October until now. Each person has habits chosen to exercise an edge case
/// (late, absent, overtime, night shift, joined mid-range, forgot to time out, ...).
/// Re-running replaces only the EMP-* data; anything else in the database is left alone.
/// Uses a fixed random seed, so every run produces the same data.
/// </summary>
public sealed class DemoDataSeeder(TitoDbContext db, CompanyClock clock, ILogger<DemoDataSeeder> logger)
{
    public const string CodePrefix = "EMP-";
    private static readonly DateOnly Start = new(2026, 10, 1);

    /// <summary>One person's habits. Times are company-local; "Sd" = standard deviation (spread).</summary>
    private sealed record Persona(
        string Name,
        TimeOnly Arrival,
        int ArrivalSdMinutes,
        double Hours,
        double HoursSd,
        double AbsenceChance = 0.04,
        DateOnly? FirstDay = null,
        Func<DateOnly, bool>? ForcedAbsent = null,
        Func<DateOnly, bool>? ExtraWorkday = null,    // e.g. weekends this person also works
        Func<DateOnly, int>? ArrivalShift = null,     // minutes added on specific days (late Mondays)
        double ForgetTimeOutChance = 0,
        bool ExactNine = false);                       // arrives on the dot around 09:00 (boundary tests)

    private static readonly Persona[] People =
    [
        new("Abdul Basit", new(8, 15), 12, 8, 0.4),
        new("Karim Uddin", new(7, 10), 8, 8.2, 0.3),                                            // early bird
        new("Nadia Rahman", new(9, 12), 12, 8, 0.4),                                            // habitually late
        new("Farhan Ahmed", new(7, 50), 10, 10.8, 0.9, AbsenceChance: 0.01,                     // overworker, some Sundays
            ExtraWorkday: d => d.DayOfWeek == DayOfWeek.Sunday && d.Day % 2 == 1),
        new("Sara Islam", new(9, 0), 0, 4.5, 0.3, ExactNine: true),                             // part-time, right at 09:00
        new("Tanvir Hossain", new(8, 30), 15, 7.8, 0.5, AbsenceChance: 0.25),                   // frequently absent
        new("Mitu Akter", new(8, 20), 10, 8, 0.3,                                               // 2-week holiday
            ForcedAbsent: d => d >= new DateOnly(2026, 11, 9) && d <= new DateOnly(2026, 11, 20)),
        new("Rafiq Chowdhury", new(8, 40), 12, 8, 0.5, ForgetTimeOutChance: 0.15),              // forgets to time out
        new("Erik Lindqvist", new(8, 10), 10, 8, 0.4, FirstDay: new DateOnly(2026, 10, 20)),    // joined mid-October
        new("Anna Svensson", new(8, 35), 8, 8, 0.3, FirstDay: new DateOnly(2026, 11, 24)),      // new hire last week
        new("Johan Berg", new(21, 30), 10, 8.5, 0.2),                                           // night shift (crosses midnight)
        new("Maria Nilsson", new(8, 30), 10, 8, 0.4,                                            // also works Saturdays
            ExtraWorkday: d => d.DayOfWeek == DayOfWeek.Saturday),
        new("Lars Eriksson", new(8, 0), 2, 8, 0.05, AbsenceChance: 0),                          // clockwork
        new("Elin Karlsson", new(8, 25), 12, 7.9, 0.4,                                          // sick week in October
            ForcedAbsent: d => d >= new DateOnly(2026, 10, 12) && d <= new DateOnly(2026, 10, 16)),
        new("Oskar Holm", new(8, 20), 8, 8, 0.4,                                                // late on Mondays only
            ArrivalShift: d => d.DayOfWeek == DayOfWeek.Monday ? 65 : 0),
        new("Fatima Begum", new(8, 40), 10, 6.2, 0.5),                                          // leaves early
        new("Sofia Andersson", new(8, 45), 15, 8, 0.6),                                         // sometimes just after 09:00
        new("Ahmed Hassan", new(8, 0), 20, 9.5, 1.6, AbsenceChance: 0.08),                      // irregular, some 12h days
        new("Ingrid Larsson", new(8, 5), 7, 8, 0.3),
        new("Nils Persson", new(8, 30), 10, 8, 0.4,                                             // no-show all of November
            ForcedAbsent: d => d.Month == 11),
    ];

    private static readonly string[] LateReasons = ["Train delayed", "Traffic on E4", "Doctor's appointment", "Dropped kids at school", "Overslept"];
    private static readonly string[] EarlyLeaveReasons = ["Child pickup", "Dentist", "Feeling unwell", "Personal errand"];

    public async Task<SeedResult> SeedAsync(CancellationToken ct)
    {
        var random = new Random(2026);   // fixed seed = same data every run
        var now = clock.UtcNow;
        var today = clock.Today;

        // 1. Remove previous demo data. ExecuteDeleteAsync = one SQL DELETE, no entities loaded.
        await db.AttendanceRecords.Where(a => a.Employee.EmployeeCode.StartsWith(CodePrefix)).ExecuteDeleteAsync(ct);
        await db.Employees.Where(e => e.EmployeeCode.StartsWith(CodePrefix)).ExecuteDeleteAsync(ct);

        // 2. Generate people and their days.
        var records = new List<AttendanceRecord>();
        for (var i = 0; i < People.Length; i++)
        {
            var persona = People[i];
            var firstDay = persona.FirstDay ?? Start;
            var employee = new Employee($"{CodePrefix}{i + 1:000}", persona.Name, ToUtc(firstDay, persona.Arrival));

            foreach (var day in new DateRange(firstDay, today).EachDay())
            {
                var works = WorkWeek.IsWorkday(day) || (persona.ExtraWorkday?.Invoke(day) ?? false);
                if (!works || (persona.ForcedAbsent?.Invoke(day) ?? false) || random.NextDouble() < persona.AbsenceChance)
                    continue;

                var record = MakeDay(employee, persona, day, random, now);
                if (record is not null)
                    records.Add(record);
            }
        }

        db.AttendanceRecords.AddRange(records);  // employees are inserted too (reachable from records)
        await db.SaveChangesAsync(ct);

        var result = new SeedResult(People.Length, records.Count, records.Count(r => r.TimeOutUtc is null), Start, today);
        logger.LogInformation("Seeded demo data: {@SeedResult}", result);
        return result;
    }

    /// <summary>One day for one person, or null if it would start in the future.</summary>
    private AttendanceRecord? MakeDay(Employee employee, Persona p, DateOnly day, Random random, DateTime nowUtc)
    {
        // Arrival: the person's usual time + random spread (+ day-specific shift, e.g. late Mondays).
        var arrivalMinutes = p.Arrival.Hour * 60 + p.Arrival.Minute
            + (int)Math.Round(Normal(random) * p.ArrivalSdMinutes)
            + (p.ArrivalShift?.Invoke(day) ?? 0);
        var arrival = new TimeOnly(0, 0).AddMinutes(arrivalMinutes);
        if (p.ExactNine)   // boundary cases: exactly 09:00:00 (on time) vs 09:00:30 / 08:59 / 09:02
            arrival = (day.Day % 4) switch
            {
                0 => new TimeOnly(9, 0, 0),
                1 => new TimeOnly(9, 0, 30),
                2 => new TimeOnly(8, 59, 0),
                _ => new TimeOnly(9, 2, 0),
            };
        else
            arrival = arrival.Add(TimeSpan.FromSeconds(random.Next(60)));

        var timeIn = ToUtc(day, arrival);
        if (timeIn > nowUtc)
            return null;   // hasn't happened yet today

        var isLate = arrival > new TimeOnly(9, 0);
        var comment = isLate && random.NextDouble() < 0.5 ? LateReasons[random.Next(LateReasons.Length)] : null;
        var record = new AttendanceRecord(employee, day, timeIn, comment);

        // Time out: usual length + spread; some people sometimes forget entirely.
        if (random.NextDouble() < p.ForgetTimeOutChance)
            return record;

        var hours = Math.Max(1, p.Hours + Normal(random) * p.HoursSd);
        var timeOut = timeIn.AddMinutes(Math.Round(hours * 60)).AddSeconds(random.Next(60));
        if (timeOut > nowUtc)
            return record;   // still working right now

        var leftEarly = hours < p.Hours - 1.2;
        record.TimeOut(timeOut, leftEarly ? EarlyLeaveReasons[random.Next(EarlyLeaveReasons.Length)] : null);
        return record;
    }

    /// <summary>Company-local date + time -> UTC. Handles the 25 Oct 2026 switch from summer to winter time.</summary>
    private DateTime ToUtc(DateOnly day, TimeOnly time) =>
        TimeZoneInfo.ConvertTimeToUtc(day.ToDateTime(time, DateTimeKind.Unspecified), clock.TimeZone);

    /// <summary>A standard normal random number (mean 0, spread 1) via the Box-Muller transform.</summary>
    private static double Normal(Random random) =>
        Math.Sqrt(-2 * Math.Log(1 - random.NextDouble())) * Math.Cos(2 * Math.PI * random.NextDouble());
}
