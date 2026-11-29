namespace Tito.Core.Attendance;

/// <summary>An employee's state for one day. Colors are the UI mapping on /list.</summary>
public enum AttendanceStatus
{
    Absent,         // grey   - no Time In that day
    Working,        // green  - timed in, not yet timed out (only possible today)
    Done,           // orange - timed in and timed out
    MissedTimeOut,  // red    - timed in, but the day ended without a Time Out ("forgot to check out")
}
