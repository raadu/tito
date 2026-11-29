import { ChangeDetectionStrategy, Component, ElementRef, input, model, viewChild } from '@angular/core';

/**
 * Compact search field with a clear (×) button. Esc also clears.
 *   <app-search-box [(value)]="query" placeholder="Search name or ID" />
 * [(value)] is two-way binding: typing updates the parent's signal, and the parent can reset it.
 */
@Component({
  selector: 'app-search-box',
  template: `
    <svg class="icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M16 16l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </svg>
    <input
      #input
      type="search"
      class="search__input"
      autocomplete="off"
      [placeholder]="placeholder()"
      [attr.aria-label]="placeholder()"
      [value]="value()"
      (input)="value.set(input.value)"
      (keydown.escape)="clear()"
    />
    @if (value()) {
      <button type="button" class="search__clear" aria-label="Clear search" (click)="clear(); input.focus()">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      align-items: center;
      width: 260px;
    }
    .icon {
      position: absolute;
      left: 10px;
      color: var(--mat-sys-on-surface-variant);
      pointer-events: none;
    }
    .search__input {
      width: 100%;
      height: 40px;
      padding: 0 40px 0 36px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--tito-radius-md);
      background: var(--mat-sys-surface-container-lowest);
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-body-large);
      outline: none;
      transition: border-color 150ms ease;
    }
    .search__input::placeholder {
      color: var(--mat-sys-on-surface-variant);
    }
    .search__input:focus {
      border-color: var(--mat-sys-primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--mat-sys-primary) 18%, transparent);
    }
    /* Hide the browser's own clear button; ours is bigger and looks the same everywhere. */
    .search__input::-webkit-search-cancel-button {
      appearance: none;
    }
    .search__clear {
      position: absolute;
      right: 4px;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: var(--tito-radius-sm);
      background: transparent;
      color: var(--mat-sys-on-surface-variant);
      cursor: pointer;
    }
    .search__clear:hover {
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }
    .search__clear:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchBox {
  readonly value = model(''); // two-way: [(value)]
  readonly placeholder = input('Search name or ID');
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  protected clear(): void {
    this.value.set('');
    this.input().nativeElement.value = '';
  }
}
