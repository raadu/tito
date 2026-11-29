import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { makeLeaderboards } from '../../../testing/stats-fixture';
import { LeaderboardPeriod, StatsClient } from '../../api/api-client';
import { Leaderboards } from './leaderboards';

describe('Leaderboards', () => {
  const leaderboard = vi.fn();

  beforeEach(() => {
    leaderboard.mockReset().mockImplementation((period: LeaderboardPeriod) => of(makeLeaderboards(period)));
    TestBed.configureTestingModule({
      imports: [Leaderboards],
      providers: [{ provide: StatsClient, useValue: { leaderboard } }],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(Leaderboards);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const board = (key: string) => el.querySelector(`[data-board="${key}"]`)!;
    const leaders = (key: string) =>
      [...board(key).querySelectorAll('[data-testid="leader"]')].map(
        (li) => `${li.querySelector('strong')?.textContent} ${li.querySelector('.value')?.textContent}`,
      );
    return { fixture, el, board, leaders };
  }

  it('shows four top-5 lists for the last month by default', async () => {
    const { leaders, board } = await render();

    expect(leaderboard).toHaveBeenCalledWith(LeaderboardPeriod.Month);
    expect(leaders('present')).toEqual(['Abdul Basit 4 days', 'Karim Uddin 1 day']);
    expect(leaders('absent')).toEqual(['Karim Uddin 2 days', 'Abdul Basit 1 day']);
    expect(board('overtime').textContent).toContain('No overtime days.');
    expect(leaders('least')).toEqual(['Karim Uddin 8h 30m', 'Abdul Basit 23h 30m']);
  });

  it('reloads when another period is chosen', async () => {
    const { fixture, el } = await render();

    [...el.querySelectorAll<HTMLButtonElement>('.pill')].find((b) => b.textContent?.includes('Year'))!.click();
    await fixture.whenStable();

    expect(leaderboard).toHaveBeenLastCalledWith(LeaderboardPeriod.Year);
  });
});
