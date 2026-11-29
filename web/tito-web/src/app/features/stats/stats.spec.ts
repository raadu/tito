import { Directive, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BaseChartDirective } from 'ng2-charts';
import { of } from 'rxjs';
import { makeLeaderboards, makeReport } from '../../../testing/stats-fixture';
import { EmployeeStats, StatsClient } from '../../api/api-client';
import { formatDateOnly } from '../../core/worked-time';
import { PAGE_SIZE, POLL_MS, Stats } from './stats';

/** Stand-in for ng2-charts: the test DOM can't draw on a <canvas>. Same selector and inputs. */
@Directive({ selector: 'canvas[baseChart]' })
class FakeChart {
  readonly type = input<unknown>();
  readonly data = input<unknown>();
  readonly options = input<unknown>();
}

describe('Stats', () => {
  const stats = vi.fn();

  beforeEach(() => {
    stats.mockReset().mockReturnValue(of(makeReport()));
    TestBed.configureTestingModule({
      imports: [Stats],
      providers: [{ provide: StatsClient, useValue: { stats, leaderboard: () => of(makeLeaderboards()) } }],
    }).overrideComponent(Stats, {
      remove: { imports: [BaseChartDirective] },
      add: { imports: [FakeChart] },
    });
  });

  afterEach(() => vi.useRealTimers());

  async function render() {
    const fixture = TestBed.createComponent(Stats);
    await fixture.whenStable(); // let rxResource load
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const all = (selector: string) => [...el.querySelectorAll(selector)].map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
    const names = () => all('[data-testid="employee-row"] .person__text strong');
    const pill = (label: string) => [...el.querySelectorAll<HTMLButtonElement>('.pill')].find((b) => b.textContent?.includes(label))!;
    const update = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, el, all, names, pill, update, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  it('loads the last 30 days by default and shows five summary tiles', async () => {
    const { el, all } = await render();

    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
    expect(stats).toHaveBeenCalledWith(formatDateOnly(from), formatDateOnly(today));

    expect(el.querySelector('[data-testid="title"]')?.textContent).toBe('Last 30 days');
    expect(el.querySelectorAll('[data-testid="leaderboard"]')).toHaveLength(4);
    expect(all('.tile__label')).toEqual(['Attendance rate', 'Average day', 'Average arrival', 'Late arrivals', 'Forgot to check out']);
    expect(all('.tile__value')).toEqual(['62.5%', '8h', '08:51', '1', '1']);
    expect(el.querySelectorAll('canvas[baseChart]')).toHaveLength(3);
  });

  it('titles a custom range with ordinal dates', async () => {
    const { el, update, component } = await render();

    component['custom'].setValue({ start: new Date(2026, 9, 1), end: new Date(2026, 9, 22) });
    component['applyCustom']();
    await update();

    expect(stats).toHaveBeenLastCalledWith('2026-10-01', '2026-10-22');
    expect(el.querySelector('[data-testid="title"]')?.textContent).toMatch(/^1st – 22nd October/);
  });

  it('sorts, filters and searches the employee table', async () => {
    const { el, names, pill, update, component } = await render();

    expect(names()).toEqual(['Abdul Basit', 'Karim Uddin']);

    const totalHeader = [...el.querySelectorAll<HTMLElement>('th')].find((th) => th.textContent?.includes('Total'))!;
    totalHeader.querySelector<HTMLElement>('.mat-sort-header-container')!.click(); // asc: smallest first
    await update();
    expect(names()).toEqual(['Karim Uddin', 'Abdul Basit']);

    pill('Forgot to check out').click();
    await update();
    expect(names()).toEqual(['Abdul Basit']);

    pill('All').click();
    component['query'].set('ID E-1002');
    await update();
    expect(names()).toEqual(['Karim Uddin']);
  });

  it('reveals employees 20 at a time', async () => {
    const report = makeReport();
    const base = report.employees[0];
    report.employees = Array.from({ length: 45 }, (_, i): EmployeeStats => ({
      ...base,
      employeeCode: `EMP-${String(i + 1).padStart(3, '0')}`,
      fullName: `Person ${String(i + 1).padStart(2, '0')}`,
    }));
    stats.mockReturnValue(of(report));
    const { el, names, update } = await render();
    const more = () => el.querySelector<HTMLButtonElement>('.list-foot button');

    expect(names()).toHaveLength(PAGE_SIZE);
    more()!.click();
    await update();
    more()!.click();
    await update();
    expect(names()).toHaveLength(45);
    expect(more()).toBeNull();
  });

  it('refreshes silently every minute only while the range includes today', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { update, component } = await render();
    expect(stats).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(POLL_MS);
    await update();
    expect(stats).toHaveBeenCalledTimes(2);

    component['custom'].setValue({ start: new Date(2026, 9, 1), end: new Date(2026, 9, 22) }); // a past range
    component['applyCustom']();
    await update();
    const calls = stats.mock.calls.length;

    vi.advanceTimersByTime(POLL_MS * 2);
    await update();
    expect(stats).toHaveBeenCalledTimes(calls);
  });
});
