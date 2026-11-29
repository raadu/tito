import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AttendanceStatus, BoardEmployeeResponse, BoardResponse, EmployeesClient } from '../../api/api-client';
import { Board, PAGE_SIZE, POLL_MS } from './board';

function employee(code: string, fullName: string, status: AttendanceStatus, timeIn?: string, timeOut?: string): BoardEmployeeResponse {
  return { employeeCode: code, fullName, status, timeInUtc: timeIn ?? null, timeOutUtc: timeOut ?? null, workedMinutes: 0 };
}

const TODAY: BoardResponse = {
  date: '2026-11-27',
  today: '2026-11-27',
  serverNowUtc: '2026-11-27T12:00:00Z',
  employees: [
    employee('EMP-001', 'Abdul Basit', AttendanceStatus.Working, '2026-11-27T08:30:00Z'),
    employee('EMP-002', 'Basit Rahman', AttendanceStatus.Done, '2026-11-27T07:00:00Z', '2026-11-27T11:00:00Z'),
    employee('EMP-009', 'Erik Lindqvist', AttendanceStatus.Absent),
    employee('EMP-010', 'Idris Khan', AttendanceStatus.Absent),
  ],
};

const OCT_22: BoardResponse = {
  date: '2026-10-22',
  today: '2026-11-27',
  serverNowUtc: '2026-11-27T12:00:00Z',
  employees: [
    employee('EMP-001', 'Abdul Basit', AttendanceStatus.Done, '2026-10-22T06:30:00Z', '2026-10-22T14:30:00Z'),
    employee('EMP-008', 'Rafiq Chowdhury', AttendanceStatus.MissedTimeOut, '2026-10-22T06:40:00Z'),
  ],
};

describe('Board', () => {
  const board = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse('2026-11-27T12:00:00Z') });
    board.mockReset().mockImplementation((date?: string) => of(date ? OCT_22 : TODAY));
    TestBed.configureTestingModule({
      imports: [Board],
      providers: [{ provide: EmployeesClient, useValue: { board } }],
    });
  });

  afterEach(() => vi.useRealTimers());

  function render() {
    const fixture = TestBed.createComponent(Board);
    vi.advanceTimersByTime(0); // let timer(0, ...) fire the first load
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const update = () => fixture.detectChanges();
    const names = () => [...el.querySelectorAll('[data-testid="row"] .row__name strong')].map((n) => n.textContent);
    const pill = (label: string) => [...el.querySelectorAll<HTMLButtonElement>('.pill')].find((b) => b.textContent?.includes(label));
    const search = () => el.querySelector<HTMLInputElement>('input[type="search"]')!;
    const type = (text: string) => {
      search().value = text;
      search().dispatchEvent(new Event('input'));
      update();
    };
    return { fixture, el, update, names, pill, search, type, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  it('shows today with live worked time for working rows', () => {
    const { el, update } = render();
    const worked = () => [...el.querySelectorAll('[data-testid="worked"]')].map((w) => w.textContent?.replace('Worked ', ''));

    expect(el.querySelector('[data-testid="title"]')?.textContent).toBe("Today's Board");
    expect(worked()).toEqual(['03:30:00', '04:00:00', '—', '—']);

    vi.advanceTimersByTime(3_000);
    update();
    expect(worked()[0]).toBe('03:30:03');
  });

  it('finds employees by ID with or without the "ID" prefix, but not names starting with "Id"', () => {
    const { names, type } = render();

    type('EMP-009');
    expect(names()).toEqual(['Erik Lindqvist']);

    type('  id   emp-009 ');
    expect(names()).toEqual(['Erik Lindqvist']);

    type('Idris');
    expect(names()).toEqual(['Idris Khan']);
  });

  it('clears the search with the × button', () => {
    const { el, names, search, type, update } = render();

    expect(el.querySelector('.search__clear')).toBeNull(); // hidden while empty
    type('Erik');
    el.querySelector<HTMLButtonElement>('.search__clear')!.click();
    update();

    expect(search().value).toBe('');
    expect(names()).toHaveLength(4);
  });

  it('filters with the phone dropdown too', () => {
    const { el, names, update } = render();
    const select = el.querySelector<HTMLSelectElement>('select.only-mobile')!;

    expect([...select.options].map((o) => o.textContent?.trim())).toContain('Working (1)');
    select.value = AttendanceStatus.Done;
    select.dispatchEvent(new Event('change'));
    update();

    expect(names()).toEqual(['Basit Rahman']);
  });

  it('reloads every minute while showing today', () => {
    render();
    expect(board).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(POLL_MS);
    expect(board).toHaveBeenCalledTimes(2);
  });

  it('shows a past day with its own title, labels and "Forgot to check out" filter, without polling', () => {
    const { el, names, pill, update, component } = render();

    component['showDate']('2026-10-22');
    vi.advanceTimersByTime(0);
    update();

    expect(board).toHaveBeenLastCalledWith('2026-10-22');
    expect(el.querySelector('[data-testid="title"]')?.textContent).toBe("22nd October's Board");
    expect(pill('Working')).toBeUndefined(); // nobody is "working" on a day that's over

    pill('Forgot to check out')!.click();
    update();
    expect(names()).toEqual(['Rafiq Chowdhury']);

    const calls = board.mock.calls.length;
    vi.advanceTimersByTime(POLL_MS * 3);
    expect(board).toHaveBeenCalledTimes(calls); // past days don't change: no polling
  });

  it('reveals rows 20 at a time', () => {
    const many = Array.from({ length: 45 }, (_, i) =>
      employee(`EMP-${String(i + 1).padStart(3, '0')}`, `Person ${String(i + 1).padStart(2, '0')}`, AttendanceStatus.Absent),
    );
    board.mockReturnValue(of({ ...TODAY, employees: many }));
    const { el, names, update } = render();
    const more = () => el.querySelector<HTMLButtonElement>('.list-foot button');

    expect(names()).toHaveLength(PAGE_SIZE);
    expect(el.querySelector('[data-testid="count"]')?.textContent).toBe('Showing 20 of 45');

    more()!.click();
    update();
    expect(names()).toHaveLength(40);

    more()!.click();
    update();
    expect(names()).toHaveLength(45);
    expect(more()).toBeNull();
  });
});
