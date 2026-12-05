import { selectSlice } from '@rx-angular/state/selections';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, Observable } from 'rxjs';
import { MovieListPageAdapter, MovieListPageModel } from './movie-list-page.adapter';
import { MovieListComponent } from '../../ui/pattern/movie-list/movie-list.component';
import { BillboardComponent } from '../../ui/pattern/billboard/billboard.component';

type Heading = { main: string; sub: string };

@Component({
  imports: [MovieListComponent, BillboardComponent],
  selector: 'ct-movies-list',
  templateUrl: './movie-list-page.component.html',
  styleUrl: './movie-list-page.component.scss',
})
export default class MovieListPageComponent {
  private readonly adapter = inject(MovieListPageAdapter);

  readonly movies = toSignal(this.adapter.movies$.pipe(map((movies) => movies ?? [])), {
    initialValue: [],
  });
  readonly loading$ = this.adapter.select('loading');
  readonly headings$: Observable<Heading> = this.adapter.select(
    selectSlice(['identifier', 'type', 'genres']),
    map(toHeading),
  );
  readonly headings = toSignal(this.headings$, { initialValue: { main: '', sub: '' } });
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

  readonly featuredKicker = computed(() => `#1 in ${this.headings().main}`);

  constructor() {
    this.adapter.set({ loading: true });
  }

  paginate() {
    this.adapter.paginate();
  }
}

function toHeading(
  routerParams: Pick<MovieListPageModel, 'type' | 'identifier' | 'genres'>,
): Heading {
  const { identifier, type, genres } = routerParams;
  // default
  let main: string = identifier;
  const sub: string = type;

  // genre identifier needs to get mapped to a real title
  if (type === 'genre') {
    main = genres[parseInt(identifier)].name;
  }

  main = main.replace(/[-_]/, ' ');

  return { main, sub };
}
