import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LeaderboardEntry, LeaderboardPeriod, StatsClient } from '../../api/api-client';
import { initials } from '../../core/people';
import { formatMinutes } from '../../core/worked-time';

/** Leaderboards reload this often (every period ends today, so they can change). */
export const LEADERBOARD_POLL_MS = 60_000;

interface Board {
  key: string;
  title: string;
  note: string;
  entries: LeaderboardEntry[];
  format: (value: number) => string;
  empty: string;
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** Four top-5 lists for a rolling period, with their own Week / Month / 90 days / Year filter. */
@Component({
  selector: 'app-leaderboards',
  templateUrl: './leaderboards.html',
  styleUrl: './leaderboards.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Leaderboards {
  private readonly client = inject(StatsClient);

  protected readonly periods = [
    { value: LeaderboardPeriod.Week, label: 'Week' },
    { value: LeaderboardPeriod.Month, label: 'Month' },
    { value: LeaderboardPeriod.Quarter, label: '90 days' },
    { value: LeaderboardPeriod.Year, label: 'Year' },
  ];
  protected readonly period = signal(LeaderboardPeriod.Month);

  protected readonly data = rxResource({
    params: () => this.period(),
    stream: ({ params }) => this.client.leaderboard(params),
  });

  protected readonly boards = computed<Board[]>(() => {
    const d = this.data.value();
    if (!d) return [];
    return [
      { key: 'present', title: 'Most present', note: 'days checked in', entries: d.mostPresent, format: days, empty: 'No one checked in yet.' },
      { key: 'absent', title: 'Most absent', note: 'workdays missed', entries: d.mostAbsent, format: days, empty: 'No absences.' },
      { key: 'overtime', title: 'Most overtime', note: 'days over 9 hours', entries: d.mostOvertime, format: days, empty: 'No overtime days.' },
      { key: 'least', title: 'Least hours', note: 'total in period', entries: d.leastHours, format: formatMinutes, empty: 'No one employed yet.' },
    ];
  });

  protected readonly initials = initials;

  /** From the phone-only period dropdown. */
  protected setPeriod(event: Event): void {
    this.period.set((event.target as HTMLSelectElement).value as LeaderboardPeriod);
  }

  /** Bar length relative to the list's largest value (0..100). */
  protected barPercent(entries: LeaderboardEntry[], value: number): number {
    const max = Math.max(...entries.map((e) => e.value), 0);
    return max === 0 ? 0 : Math.max(4, Math.round((value / max) * 100)); // at least a sliver, so 0h is still visible
  }

  constructor() {
    const timer = setInterval(() => {
      if (this.data.status() === 'resolved') this.data.reload();
    }, LEADERBOARD_POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
