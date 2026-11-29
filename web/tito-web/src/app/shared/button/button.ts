import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'md' | 'sm' | 'icon'; // md = 48px forms, sm = 36px toolbars, icon = 36px square

/**
 * The app's one button style. Attach it to a native element so all native behaviour stays:
 *   <button appButton type="submit" [loading]="saving()">Save</button>
 *   <button appButton variant="secondary" (click)="back()">Back</button>
 *   <button appButton variant="ghost" size="icon" aria-label="Refresh"><svg ...></svg></button>
 */
@Component({
  selector: 'button[appButton], a[appButton]',
  template: `
    <span class="label"><ng-content /></span>
    @if (loading()) {
      <span class="spinner" aria-hidden="true"></span>
    }
  `,
  styleUrl: './button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // `host` binds attributes/classes on the <button> element itself.
  host: {
    '[attr.data-variant]': 'variant()',
    '[attr.data-size]': 'size()',
    '[class.is-loading]': 'loading()',
    '[attr.aria-busy]': 'loading() || null', // null removes the attribute
  },
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly loading = input(false, { transform: booleanAttribute }); // allows plain `loading`
}
