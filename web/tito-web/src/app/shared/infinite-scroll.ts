import { DestroyRef, Directive, ElementRef, afterNextRender, inject, output } from '@angular/core';

/**
 * Emits when the element it sits on scrolls into view (or within 200px of it).
 * Put it on an empty "sentinel" element after a list to load more rows:
 *   <div (appInfiniteScroll)="showMore()"></div>
 */
@Directive({ selector: '[appInfiniteScroll]' })
export class InfiniteScroll {
  readonly appInfiniteScroll = output<void>();

  constructor() {
    const element = inject(ElementRef<HTMLElement>).nativeElement;
    const destroyRef = inject(DestroyRef);

    // afterNextRender: browser-only code, run once the element is in the page.
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return; // very old browsers / test DOM

      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          this.appInfiniteScroll.emit();
          // If the new rows still don't fill the screen, the sentinel stays visible and the
          // observer wouldn't fire again (it only reports changes). Re-observing after the
          // new rows render makes it report the current state once more.
          setTimeout(() => {
            observer.unobserve(element);
            observer.observe(element);
          }, 50);
        },
        { rootMargin: '200px' }, // start loading a bit before the user reaches the end
      );
      observer.observe(element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
