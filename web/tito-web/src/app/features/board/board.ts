import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { BehaviorSubject, EMPTY, Subject, catchError, finalize, map, merge, of, switchMap, timer } from 'rxjs';
import { AttendanceStatus, BoardResponse, EmployeesClient } from '../../api/api-client';
import { initials, matchesPerson } from '../../core/people';
import { clockOffsetMs, formatDateOnly, formatDuration, ordinalDate, parseDateOnly, secondsBetween } from '../../core/worked-time';
import { Button } from '../../shared/button/button';
import { InfiniteScroll } from '../../shared/infinite-scroll';
import { SearchBox } from '../../shared/search-box/search-box';
import { STATUS_LABELS, StatusChip } from '../../shared/status-chip/status-chip';

/** Today's board reloads this often. Past days don't change, so they load once. */
export const POLL_MS = 60_000;
/** Rows revealed per scroll step. */
export const PAGE_SIZE = 20;

type Filter = 'all' | AttendanceStatus;

/** What one row on the board shows (already formatted for display). */
interface BoardRow {
  employeeCode: string;
  fullName: string;
  initials: string;
  status: AttendanceStatus;
  timeInUtc: string | null;
  timeOutUtc: string | null;
  worked: string;
}

@Component({
  selector: 'app-board',
  imports: [DatePipe, MatDatepickerModule, Button, InfiniteScroll, SearchBox, StatusChip],
  templateUrl: './board.html',
  styleUrl: './board.scss',
  providers: [provideNativeDateAdapter()], // for the Change Date calendar
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Board {
  private readonly client = inject(EmployeesClient);
  /** The day being shown: null = today (live). A BehaviorSubject always has a current value. */
  private readonly date$ = new BehaviorSubject<string | null>(null);
  private readonly refresh$ = new Subject<void>();

  protected readonly board = signal<BoardResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly lastUpdated = signal<number | null>(null);
  private readonly offsetMs = signal(0);
  private readonly now = signal(Date.now());

  protected readonly filter = signal<Filter>('all');
  protected readonly query = signal('');

  // ---- Which day ----
  protected readonly isToday = computed(() => {
    const b = this.board();
    return !b || b.date === b.today;
  });
  protected readonly title = computed(() => {
    const b = this.board();
    return !b || this.isToday() ? "Today's Board" : `${ordinalDate(b.date, b.today)}'s Board`;
  });
  protected readonly shownDate = computed(() => (this.board() ? parseDateOnly(this.board()!.date) : null));
  protected readonly maxDate = computed(() => parseDateOnly(this.board()?.today ?? formatDateOnly(new Date())));

  /** Wording depends on the day: "Not in yet" today, "Absent" for a day that's over. */
  protected readonly labels = computed<Record<AttendanceStatus, string>>(() =>
    this.isToday()
      ? STATUS_LABELS
      : { ...STATUS_LABELS, [AttendanceStatus.Absent]: 'Absent', [AttendanceStatus.Done]: 'Done' },
  );

  /** Filter pills. "Working" only exists today; on a past day an open record is "Forgot to check out". */
  protected readonly filters = computed<{ value: Filter; label: string }[]>(() => {
    const statuses = this.isToday()
      ? [AttendanceStatus.Working, AttendanceStatus.Done, AttendanceStatus.Absent, AttendanceStatus.MissedTimeOut]
      : [AttendanceStatus.Done, AttendanceStatus.Absent, AttendanceStatus.MissedTimeOut];
    return [{ value: 'all', label: 'All' }, ...statuses.map((s) => ({ value: s, label: this.labels()[s] }))];
  });

  protected readonly counts = computed<Record<Filter, number>>(() => {
    const employees = this.board()?.employees ?? [];
    const count = (status: AttendanceStatus) => employees.filter((e) => e.status === status).length;
    return {
      all: employees.length,
      [AttendanceStatus.Working]: count(AttendanceStatus.Working),
      [AttendanceStatus.Done]: count(AttendanceStatus.Done),
      [AttendanceStatus.Absent]: count(AttendanceStatus.Absent),
      [AttendanceStatus.MissedTimeOut]: count(AttendanceStatus.MissedTimeOut),
    };
  });

  /** Filtered + searched rows. Re-evaluates every second because Working rows read now(). */
  protected readonly rows = computed<BoardRow[]>(() => {
    const filter = this.filter();
    const query = this.query();
    const nowMs = this.now() + this.offsetMs();

    return (this.board()?.employees ?? [])
      .filter((e) => filter === 'all' || e.status === filter)
      .filter((e) => matchesPerson(query, e.fullName, e.employeeCode)) // "Abdul", "EMP-009", "ID EMP-009"
      .map((e) => ({
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        initials: initials(e.fullName),
        status: e.status,
        timeInUtc: e.timeInUtc,
        timeOutUtc: e.timeOutUtc,
        worked:
          e.status === AttendanceStatus.Working && e.timeInUtc
            ? formatDuration(secondsBetween(e.timeInUtc, nowMs))
            : e.status === AttendanceStatus.Done && e.timeInUtc && e.timeOutUtc
              ? formatDuration(secondsBetween(e.timeInUtc, Date.parse(e.timeOutUtc)))
              : '—',
      }));
  });

  // ---- Infinite scroll: reveal PAGE_SIZE more rows each time the end comes into view ----
  // linkedSignal resets to one page when the day, filter or search changes, but NOT on the
  // 1-minute refresh (the key is a string, so an identical day/filter/search is "no change").
  protected readonly visibleCount = linkedSignal({
    source: () => `${this.board()?.date}|${this.filter()}|${this.query()}`,
    computation: () => PAGE_SIZE,
  });
  protected readonly visibleRows = computed(() => this.rows().slice(0, this.visibleCount()));
  protected readonly remaining = computed(() => Math.max(0, this.rows().length - this.visibleCount()));

  constructor() {
    // Each new day (or manual refresh) restarts loading: today polls every minute, a past day loads once.
    merge(this.date$, this.refresh$.pipe(map(() => this.date$.value)))
      .pipe(
        switchMap((date) => (date === null ? timer(0, POLL_MS) : of(0)).pipe(switchMap(() => this.load(date)))),
        takeUntilDestroyed(), // stop polling when the page is closed
      )
      .subscribe((board) => {
        this.board.set(board);
        this.offsetMs.set(clockOffsetMs(board.serverNowUtc, Date.now()));
        this.lastUpdated.set(Date.now());
        this.failed.set(false);
      });

    const ticker = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(ticker));
  }

  protected refresh(): void {
    this.refresh$.next();
  }

  /** From the calendar. Picking today switches back to the live board. */
  protected pickDate(date: Date | null): void {
    if (!date) return;
    const iso = formatDateOnly(date);
    this.showDate(iso === this.board()?.today ? null : iso);
  }

  protected showDate(date: string | null): void {
    if (date === this.date$.value) return;
    this.board.set(null); // show the loading rows instead of the previous day's data
    this.filter.set('all');
    this.date$.next(date);
  }

  /** From the phone-only status dropdown. */
  protected setFilter(event: Event): void {
    this.filter.set((event.target as HTMLSelectElement).value as Filter);
  }

  protected showMore(): void {
    if (this.remaining() > 0) this.visibleCount.update((n) => n + PAGE_SIZE);
  }

  private load(date: string | null) {
    this.loading.set(true);
    return this.client.board(date ?? undefined).pipe(
      catchError(() => {
        this.failed.set(true); // keep showing the last good data; polling continues
        return EMPTY;
      }),
      finalize(() => this.loading.set(false)),
    );
  }
}
