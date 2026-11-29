using Tito.Core.Common;

namespace Tito.Core.Stats;

/// <summary>An inclusive range of company-local dates. Always valid once constructed.</summary>
public sealed record DateRange
{
    public const int MaxDays = 366;

    public DateRange(DateOnly from, DateOnly to)
    {
        if (to < from)
            throw new DomainException(DomainError.Validation, "'from' must be on or before 'to'.");
        if (to.DayNumber - from.DayNumber + 1 > MaxDays)
            throw new DomainException(DomainError.Validation, $"A date range can cover at most {MaxDays} days.");

        From = from;
        To = to;
    }

    public DateOnly From { get; }
    public DateOnly To { get; }

    /// <summary>Every date from From to To, in order. `yield return` produces them lazily, one at a time.</summary>
    public IEnumerable<DateOnly> EachDay()
    {
        for (var day = From; day <= To; day = day.AddDays(1))
            yield return day;
    }
}

/// <summary>Which days people are expected at work.</summary>
public static class WorkWeek
{
    // Pattern matching: "DayOfWeek is not Saturday and not Sunday".
    public static bool IsWorkday(DateOnly date) =>
        date.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday);
}
