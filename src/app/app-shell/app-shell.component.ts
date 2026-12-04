import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { distinctUntilChanged, filter, map } from 'rxjs';
import { TMDBMovieGenreModel } from '../data-access/api/model/movie-genre.model';
import { RouterState } from '../shared/router/router.state';
import { getIdentifierOfTypeAndLayoutUtil } from '../shared/router/get-identifier-of-type-and-layout.util';
import { GenreResource } from '../data-access/api/resources/genre.resource';
import { rxEffects } from '@rx-angular/state/effects';
import { HamburgerButtonComponent } from '../ui/component/hamburger-button/hamburger-button.component';
import { SideDrawerComponent } from '../ui/component/side-drawer/side-drawer.component';
import { SearchBarComponent } from '../ui/component/search-bar/search-bar.component';
import { DarkModeToggleComponent } from '../ui/component/dark-mode-toggle/dark-mode-toggle.component';
import { FastSvgComponent } from '@push-based/ngx-fast-svg';
import { toSignal } from '@angular/core/rxjs-interop';
// Only used inside the shell's `@defer` block, which keeps it (and the auth
// code it pulls in) in its own lazy chunk. Referencing it anywhere outside that
// block would pull it back into the main bundle.
import AccountMenuComponent from './account-menu/account-menu.component';

@Component({
  imports: [
    RouterLink,
    FastSvgComponent,
    HamburgerButtonComponent,
    SideDrawerComponent,
    SearchBarComponent,
    DarkModeToggleComponent,
    RouterLinkActive,
    AccountMenuComponent,
  ],
  selector: 'app-shell',
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent {
  private readonly router = inject(Router);
  public readonly routerState = inject(RouterState);
  public genreResource = inject(GenreResource);

  protected readonly sideDrawerOpen = signal(false);

  search$ = this.routerState.select(getIdentifierOfTypeAndLayoutUtil('search', 'list'));
  protected readonly search = toSignal(this.search$, { initialValue: '' });

  constructor() {
    rxEffects(({ register }) => {
      register(
        this.router.events.pipe(
          filter((e) => e instanceof NavigationEnd),
          map((e) => (e as NavigationEnd).urlAfterRedirects),
          distinctUntilChanged(),
        ),
        () => this.closeSidenav(),
      );
    });
  }

  readonly genres = toSignal(this.genreResource.getGenresCached(), {
    initialValue: [] as TMDBMovieGenreModel[],
  });

  searchMovie(term: string) {
    void this.router.navigate([term === '' ? 'list/category/popular' : `list/search/${term}`]);
  }

  closeSidenav = () => {
    this.sideDrawerOpen.set(false);
  };
}
