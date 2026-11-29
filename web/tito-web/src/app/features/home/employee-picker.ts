import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AttendanceStatus, EmployeesClient } from '../../api/api-client';
import { Employee } from '../../core/attendance-session';
import { initials, matchesPerson } from '../../core/people';
import { Button } from '../../shared/button/button';
import { SearchBox } from '../../shared/search-box/search-box';

/**
 * Scrollable list of every employee with today's status. Clicking a name emits `picked`;
 * the parent (Home) starts the check-in. Not paged: the whole list is one small request.
 */
@Component({
  selector: 'app-employee-picker',
  imports: [Button, SearchBox],
  templateUrl: './employee-picker.html',
  styleUrl: './employee-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeePicker {
  private readonly client = inject(EmployeesClient);

  /** Code of the employee being checked in (shows a spinner on that row, disables the rest). */
  readonly busyCode = input<string | null>(null);
  readonly picked = output<Employee>();

  protected readonly query = signal('');
  protected readonly employees = rxResource({ stream: () => this.client.board() });

  protected readonly rows = computed(() =>
    (this.employees.value()?.employees ?? [])
      .filter((e) => matchesPerson(this.query(), e.fullName, e.employeeCode))
      .map((e) => ({ ...e, initials: initials(e.fullName) })),
  );

  protected readonly statusText: Partial<Record<AttendanceStatus, string>> = {
    [AttendanceStatus.Working]: 'Working',
    [AttendanceStatus.Done]: 'Done',
  };

  protected pick(employeeCode: string, fullName: string): void {
    if (!this.busyCode()) this.picked.emit({ employeeCode, fullName });
  }
}
