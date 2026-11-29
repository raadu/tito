import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ABDUL, makeStatus } from '../../../testing/fixtures';
import { AttendanceClient, AttendanceStatus, EmployeesClient } from '../../api/api-client';
import { AttendanceSession } from '../../core/attendance-session';
import { Home } from './home';

const BOARD = {
  date: '2026-11-27',
  today: '2026-11-27',
  serverNowUtc: '2026-11-27T12:00:00Z',
  employees: [
    { employeeCode: 'E-1001', fullName: 'Abdul Basit', status: AttendanceStatus.Working, timeInUtc: '2026-11-27T08:00:00Z', timeOutUtc: null, workedMinutes: 240 },
    { employeeCode: 'EMP-009', fullName: 'Erik Lindqvist', status: AttendanceStatus.Absent, timeInUtc: null, timeOutUtc: null, workedMinutes: 0 },
  ],
};

describe('Home', () => {
  const status = vi.fn();

  beforeEach(() => {
    status.mockReset().mockReturnValue(of(makeStatus()));
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideRouter([]),
        { provide: AttendanceClient, useValue: { status } },
        { provide: EmployeesClient, useValue: { board: () => of(BOARD) } },
      ],
    });
  });

  function render() {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const type = (name: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(`input[formcontrolname="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input')); // tell the reactive form the value changed
    };
    const submit = () => {
      el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      fixture.detectChanges();
    };
    return { el, type, submit };
  }

  it('does not call the API when the form is empty', () => {
    const { el, submit } = render();
    submit();

    expect(status).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Employee ID is required.');
  });

  it('trims input, loads status, stores the session and opens /checkin', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { type, submit } = render();

    type('employeeCode', '  E-1001 ');
    type('fullName', ' Abdul Basit  ');
    submit();

    expect(status).toHaveBeenCalledWith('E-1001', 'Abdul Basit');
    expect(TestBed.inject(AttendanceSession).employee()).toEqual(ABDUL);
    expect(navigate).toHaveBeenCalledWith(['/checkin']);
  });

  it('lists employees and checks one in with a single click', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Home);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const items = () => [...el.querySelectorAll<HTMLButtonElement>('[data-testid="employee"]')];

    expect(items().map((b) => b.querySelector('strong')?.textContent)).toEqual(['Abdul Basit', 'Erik Lindqvist']);
    expect(items()[0].textContent).toContain('Working');

    items()[1].click();

    expect(status).toHaveBeenCalledWith('EMP-009', 'Erik Lindqvist');
    expect(TestBed.inject(AttendanceSession).employee()).toEqual({ employeeCode: 'EMP-009', fullName: 'Erik Lindqvist' });
    expect(navigate).toHaveBeenCalledWith(['/checkin']);
  });
});
