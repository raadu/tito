import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Logo } from './shared/logo/logo';

interface NavLink {
  path: string;
  label: string;
  /** URLs that highlight this tab, e.g. "Check in" stays active on /checkin. */
  matches: string[];
}

/** The layout around every page: brand bar + navigation on top, current route below. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, Logo],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly router = inject(Router);

  protected readonly links: NavLink[] = [
    { path: '/', label: 'Check in', matches: ['/', '/checkin'] },
    { path: '/list', label: 'Board', matches: ['/list'] },
    { path: '/stats', label: 'Stats', matches: ['/stats'] },
  ];

  /** Current path (no query string), updated after every navigation. */
  private readonly path = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url.split('?')[0]),
    ),
    { initialValue: this.router.url.split('?')[0] },
  );

  protected isActive(link: NavLink): boolean {
    return link.matches.includes(this.path());
  }
}
