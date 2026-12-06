import { selectSlice } from '@rx-angular/state/selections';
import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, Observable } from 'rxjs';
import { MovieListPageAdapter, MovieListPageModel } from './movie-list-page.adapter';
import { MovieListComponent } from '../../ui/pattern/movie-list/movie-list.component';
import { BillboardComponent } from '../../ui/pattern/billboard/billboard.component';
import { PageTitle } from '../../shared/router/page-title';

@Component({
  imports: [MovieListComponent, BillboardComponent],
  selector: 'ct-movies-list',
  templateUrl: './movie-list-page.component.html',
  styleUrl: './movie-list-page.component.scss',
})
export default class MovieListPageComponent {
  private readonly adapter = inject(MovieListPageAdapter);
  private readonly pageTitle = inject(PageTitle);

  readonly movies = toSignal(this.adapter.movies$.pipe(map((movies) => movies ?? [])), {
    initialValue: [],
  });
  readonly loading$ = this.adapter.select('loading');
  /** The page heading and tab title, e.g. "Popular" or "Science Fiction". */
  readonly heading$: Observable<string> = this.adapter.select(
    selectSlice(['identifier', 'type', 'genres']),
    map(toHeading),
  );
  readonly heading = toSignal(this.heading$, { initialValue: '' });
  readonly loading = toSignal(this.loading$, { initialValue: false });

  /**
   * Categories and genres open with the top movie as a billboard. Search
   * results don't: a "#1 result" isn't a pick worth featuring.
   */
  private readonly type = toSignal(this.adapter.select('type'));

  /** The movie shown in the billboard, or `undefined` when there is none. */
  readonly featured = computed(() => {
    if (this.type() === 'search') {
      return undefined;
    }
    return this.movies()[0];
  });

  /** The grid skips the featured movie so it isn't shown twice. */
  readonly gridMovies = computed(() => {
    const movies = this.movies();
    return this.featured() ? movies.slice(1) : movies;
  });

  readonly featuredKicker = computed(() => `#1 in ${this.heading()}`);

  constructor() {
    this.adapter.set({ loading: true });

    effect(() => {
      const heading = this.heading();
      if (heading) {
        this.pageTitle.set(heading);
      }
    });
  }

  paginate() {
    this.adapter.paginate();
  }
}

/**
 * The heading for a list route:
 * - a category, from its identifier: "top_rated" → "Top rated"
 * - a genre, by name: "Science Fiction"
 * - a search, with the query: Results for "matrix"
 */
function toHeading(
  routerParams: Pick<MovieListPageModel, 'type' | 'identifier' | 'genres'>,
): string {
  const { identifier, type, genres } = routerParams;

  if (type === 'genre') {
    return genres[parseInt(identifier)]?.name ?? '';
  }
  if (type === 'search') {
    return `Results for “${identifier}”`;
  }
  return capitalize(identifier.replace(/[-_]/g, ' '));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
