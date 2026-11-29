import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { BaseChartDirective } from 'ng2-charts';
import { tap } from 'rxjs';
import { EmployeeStats, StatsClient } from '../../api/api-client';
import { initials, matchesPerson } from '../../core/people';
import { formatDateOnly, formatMinutes, formatTimeOfDay, ordinalRange, parseDateOnly } from '../../core/worked-time';
import { Button } from '../../shared/button/button';
import { InfiniteScroll } from '../../shared/infinite-scroll';
import { SearchBox } from '../../shared/search-box/search-box';
import { Leaderboards } from './leaderboards';
import { arrivalsChart, attendanceChart, chartDays, COLORS, hoursChart } from './stats-charts';

type Preset = '7d' | '30d' | 'month' | '90d';
interface Range {
  from: string;
  to: string;
}
/** Employee-table filter: everyone, or only people with at least one late day / absence / missed time-out. */
type TableFilter = 'all' | 'late' | 'absent' | 'missed';

/** Same limit as DateRange.MaxDays in Tito.Core. */
const MAX_DAYS = 366;
/** A range that includes today reloads this often (silently). */
export const POLL_MS = 60_000;
/** Employee rows revealed per scroll step. */
export const PAGE_SIZE = 20;

const PRESETS: { value: Preset; label: string; title: string }[] = [
  { value: '7d', label: '7 days', title: 'Last 7 days' },
  { value: '30d', label: '30 days', title: 'Last 30 days' },
  { value: 'month', label: 'This month', title: 'This month' },
  { value: '90d', label: '90 days', title: 'Last 90 days' },
];

/** Device "today" for the presets; the server still validates every range. */
function presetRange(preset: Preset, today = new Date()): Range {
  const to = formatDateOnly(today);
  const daysBack = (n: number) => formatDateOnly(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1)));
  switch (preset) {
    case '7d':
      return { from: daysBack(7), to };
    case '30d':
      return { from: daysBack(30), to };
    case '90d':
      return { from: daysBack(90), to };
    case 'month':
      return { from: formatDateOnly(new Date(today.getFullYear(), today.getMonth(), 1)), to };
  }
}

@Component({
  selector: 'app-stats',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatDatepickerModule,
    MatSortModule,
    MatTableModule,
    BaseChartDirective,
    Button,
    InfiniteScroll,
    Leaderboards,
    SearchBox,
  ],
  templateUrl: './stats.html',
  styleUrl: './stats.scss',
  providers: [provideNativeDateAdapter()], // the calendar works with plain JS Dates; lazy-loaded with this page
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Stats {
  private readonly client = inject(StatsClient);

  // ---- Which range ----
  protected readonly presets = PRESETS;
  protected readonly preset = signal<Preset | null>('30d'); // null = custom range
  protected readonly range = signal<Range>(presetRange('30d'));
  protected readonly lastUpdated = signal<number | null>(null);

  /** Loads whenever range() changes; reload() refreshes the same range. */
  protected readonly report = rxResource({
    params: () => this.range(),
    stream: ({ params }) => this.client.stats(params.from, params.to).pipe(tap(() => this.lastUpdated.set(Date.now()))),
  });
  /** 'loading' = a new range (dim the page); 'reloading' = the silent 1-minute refresh (don't). */
  protected readonly switching = computed(() => this.report.status() === 'loading');

  protected readonly today = new Date();
  protected readonly includesToday = computed(() => this.range().to >= formatDateOnly(new Date()));
  protected readonly title = computed(() => {
    const preset = PRESETS.find((p) => p.value === this.preset());
    const { from, to } = this.range();
    return preset ? preset.title : ordinalRange(from, to, formatDateOnly(new Date()));
  });

  // The range calendar (Material's date range input works with JS Dates).
  protected readonly custom = new FormGroup({
    start: new FormControl<Date | null>(parseDateOnly(this.range().from)),
    end: new FormControl<Date | null>(parseDateOnly(this.range().to)),
  });

  // ---- Summary tiles ----
  protected readonly summary = computed(() => this.report.value()?.summary ?? null);
  protected readonly tiles = computed(() => {
    const s = this.summary();
    if (!s) return [];
    return [
      { key: 'rate', label: 'Attendance rate', value: s.attendanceRate === null ? '—' : `${Math.round(s.attendanceRate * 1000) / 10}%`, note: `${s.presentDays} present`, note2: `${s.absentDays} absent` },
      { key: 'day', label: 'Average day', value: formatMinutes(s.averageWorkedMinutes), note: 'per finished day', note2: null },
      { key: 'arrival', label: 'Average arrival', value: formatTimeOfDay(s.averageArrival), note: `late after ${formatTimeOfDay(s.lateAfter)}`, note2: null },
      { key: 'late', label: 'Late arrivals', value: String(s.lateArrivals), note: `of ${s.presentDays} arrivals`, note2: null },
      { key: 'missed', label: 'Forgot to check out', value: String(s.missedTimeOuts), note: 'days left open', note2: null },
    ];
  });

  // ---- Charts (rebuilt only when the report changes) ----
  protected readonly colors = COLORS;
  protected readonly hasDays = computed(() => chartDays(this.report.value()?.daily ?? []).length > 0);
  protected readonly hasArrivals = computed(() => (this.report.value()?.arrivals.length ?? 0) > 0);
  protected readonly attendance = computed(() => attendanceChart(this.report.value()?.daily ?? []));
  protected readonly hours = computed(() => hoursChart(this.report.value()?.daily ?? []));
  protected readonly arrivals = computed(() => arrivalsChart(this.report.value()?.arrivals ?? []));

  // ---- Employee table: filter + search + sort + infinite scroll ----
  protected readonly columns = [
    'fullName',
    'daysPresent',
    'daysAbsent',
    'totalWorkedMinutes',
    'averageWorkedMinutes',
    'averageArrival',
    'lateArrivals',
    'overtimeDays',
    'missedTimeOuts',
  ];
  protected readonly tableFilter = signal<TableFilter>('all');
  protected readonly query = signal('');
  protected readonly sort = signal<Sort>({ active: 'fullName', direction: 'asc' });

  private readonly employees = computed(() => this.report.value()?.employees ?? []);
  protected readonly tableFilters = computed(() => {
    const all = this.employees();
    const count = (test: (e: EmployeeStats) => boolean) => all.filter(test).length;
    return [
      { value: 'all' as const, label: 'All', count: all.length },
      { value: 'late' as const, label: 'Late', count: count((e) => e.lateArrivals > 0) },
      { value: 'absent' as const, label: 'Absent', count: count((e) => e.daysAbsent > 0) },
      { value: 'missed' as const, label: 'Forgot to check out', count: count((e) => e.missedTimeOuts > 0) },
    ];
  });

  protected readonly tableRows = computed(() => {
    const filter = this.tableFilter();
    const query = this.query();
    const rows = this.employees()
      .filter(
        (e) =>
          filter === 'all' ||
          (filter === 'late' && e.lateArrivals > 0) ||
          (filter === 'absent' && e.daysAbsent > 0) ||
          (filter === 'missed' && e.missedTimeOuts > 0),
      )
      .filter((e) => matchesPerson(query, e.fullName, e.employeeCode));

    const { active, direction } = this.sort();
    if (!direction) return rows;
    const key = active as keyof EmployeeStats;
    const factor = direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const [x, y] = [a[key], b[key]];
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // "—" always last
      return compare(x, y) * factor;
    });
  });

  // Back to one page when the range, filter, search or sort changes (not on the silent refresh).
  protected readonly visibleCount = linkedSignal({
    source: () => `${this.range().from}|${this.range().to}|${this.tableFilter()}|${this.query()}|${this.sort().active}|${this.sort().direction}`,
    computation: () => PAGE_SIZE,
  });
  protected readonly visibleRows = computed(() => this.tableRows().slice(0, this.visibleCount()));
  protected readonly remaining = computed(() => Math.max(0, this.tableRows().length - this.visibleCount()));

  // Template helpers
  protected readonly initials = initials;
  protected readonly formatMinutes = formatMinutes;
  protected readonly formatTimeOfDay = formatTimeOfDay;
  protected readonly parseDate = parseDateOnly;

  constructor() {
    // Silent refresh while the range includes today (past ranges don't change).
    const timer = setInterval(() => {
      if (this.includesToday() && this.report.status() === 'resolved') this.report.reload();
    }, POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected choosePreset(preset: Preset): void {
    const range = presetRange(preset);
    this.preset.set(preset);
    this.range.set(range);
    this.custom.setValue({ start: parseDateOnly(range.from), end: parseDateOnly(range.to) }, { emitEvent: false });
  }

  /** Called when the range calendar sets an end date. Applies only complete, sane ranges. */
  protected applyCustom(): void {
    const { start, end } = this.custom.getRawValue();
    if (!start || !end || end < start) return;
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
    if (days > MAX_DAYS) return; // the API would reject it
    const range = { from: formatDateOnly(start), to: formatDateOnly(end) };
    if (range.from === this.range().from && range.to === this.range().to) return;
    this.preset.set(null);
    this.range.set(range);
  }

  /** From the phone-only range dropdown. */
  protected choosePresetFrom(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as Preset;
    if (value) this.choosePreset(value);
  }

  /** From the phone-only employee-filter dropdown. */
  protected setTableFilter(event: Event): void {
    this.tableFilter.set((event.target as HTMLSelectElement).value as TableFilter);
  }

  protected refresh(): void {
    this.report.reload();
  }

  protected showMore(): void {
    if (this.remaining() > 0) this.visibleCount.update((n) => n + PAGE_SIZE);
  }
}

/** Ascending comparison of two numbers or two strings (case-insensitive). */
function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base' });
}
