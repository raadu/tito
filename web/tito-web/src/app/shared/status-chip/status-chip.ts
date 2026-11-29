import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AttendanceStatus } from '../../api/api-client';

export const STATUS_LABELS: Record<AttendanceStatus, string> = {
  [AttendanceStatus.Absent]: 'Not in yet',
  [AttendanceStatus.Working]: 'Working',
  [AttendanceStatus.Done]: 'Done today',
  [AttendanceStatus.MissedTimeOut]: 'Forgot to check out',
};

/** Colored chip: grey = absent, green (pulsing) = working, orange = done, red = forgot to check out. */
@Component({
  selector: 'app-status-chip',
  template: `{{ label() }}`,
  styles: `
    :host {
      --chip: var(--tito-absent);
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 6px;
      padding: var(--tito-space-1) 10px;
      border-radius: var(--tito-radius-sm);
      background: color-mix(in srgb, var(--chip) 12%, transparent);
      color: var(--chip);
      font: var(--mat-sys-label-medium);
      font-weight: 600;
      white-space: nowrap;
    }
    :host::before {
      content: '';
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
    }
    :host([data-status='Working']) {
      --chip: var(--tito-working);
    }
    :host([data-status='Working'])::before {
      animation: pulse 1.6s ease-in-out infinite;
    }
    :host([data-status='Done']) {
      --chip: var(--tito-done);
    }
    :host([data-status='MissedTimeOut']) {
      --chip: var(--tito-missed);
    }
    @keyframes pulse {
      50% {
        opacity: 0.35;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host([data-status='Working'])::before {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-status]': 'status()' },
})
export class StatusChip {
  readonly status = input.required<AttendanceStatus>();
  /** Optional wording override, e.g. "Absent" instead of "Not in yet" on a past day's board. */
  readonly text = input<string | null>(null);
  protected readonly label = computed(() => this.text() ?? STATUS_LABELS[this.status()]);
}
