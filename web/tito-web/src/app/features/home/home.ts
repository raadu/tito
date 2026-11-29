import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AttendanceClient } from '../../api/api-client';
import { AttendanceSession, Employee } from '../../core/attendance-session';
import { Button } from '../../shared/button/button';
import { EmployeePicker } from './employee-picker';

/** Same limits as Employee.CodeMaxLength / NameMaxLength in Tito.Core. */
export const CODE_MAX_LENGTH = 20;
export const NAME_MAX_LENGTH = 100;

@Component({
  selector: 'app-home',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, Button, EmployeePicker],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush, // re-render only when signals/inputs change
})
export class Home {
  private readonly attendance = inject(AttendanceClient);
  private readonly session = inject(AttendanceSession);
  private readonly router = inject(Router);

  protected readonly codeMax = CODE_MAX_LENGTH;
  protected readonly nameMax = NAME_MAX_LENGTH;
  protected readonly loading = signal(false);

  // Pre-fill when coming back from /checkin so the user doesn't retype.
  private readonly previous = this.session.employee();
  protected readonly form = inject(NonNullableFormBuilder).group({
    employeeCode: [this.previous?.employeeCode ?? '', [Validators.required, Validators.maxLength(CODE_MAX_LENGTH)]],
    fullName: [this.previous?.fullName ?? '', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]],
  });

  /** Code of the employee clicked in the list while their status loads. */
  protected readonly busyCode = signal<string | null>(null);

  /** The form: for new employees, or anyone not on the list yet. */
  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // show the red error messages
      return;
    }

    const { employeeCode, fullName } = this.form.getRawValue();
    this.loading.set(true);
    this.start({ employeeCode: employeeCode.trim(), fullName: fullName.trim() }, () => this.loading.set(false));
  }

  /** A click on a name in the list: same as filling the form and pressing Continue. */
  protected pick(employee: Employee): void {
    this.form.setValue(employee); // show who is being checked in
    this.busyCode.set(employee.employeeCode);
    this.start(employee, () => this.busyCode.set(null));
  }

  /** Loads today's status, remembers it for /checkin and goes there. */
  private start(employee: Employee, done: () => void): void {
    this.attendance
      .status(employee.employeeCode, employee.fullName)
      .pipe(finalize(done)) // runs on success AND error, like `finally`
      .subscribe({
        next: (status) => {
          this.session.start(employee, status);
          void this.router.navigate(['/checkin']);
        },
        error: () => {}, // the interceptor already showed the message (e.g. 409 name mismatch)
      });
  }
}
