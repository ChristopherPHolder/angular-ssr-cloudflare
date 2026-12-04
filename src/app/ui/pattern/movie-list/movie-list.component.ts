import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StarRatingComponent } from '../star-rating/star-rating.component';
import { ElementVisibilityDirective } from '../../../shared/cdk/element-visibility/element-visibility.directive';
import { FastSvgComponent } from '@push-based/ngx-fast-svg';
import { GridListComponent } from '../../component/grid-list/grid-list.component';
import { Movie } from '../../../state/movie.state';

@Component({
  imports: [
    RouterLink,
    StarRatingComponent,
    ElementVisibilityDirective,
    FastSvgComponent,
    GridListComponent,
    NgOptimizedImage,
  ],
  selector: 'ui-movie-list',
  template: `
    @if (moviesListVisible()) {
      <ui-grid-list>
        <!--
            **🚀 Perf Tip for TBT:**
            Use \`@for\` to keep rendering non-blocking instead of relying on \`ngFor\` or \`rxFor\`.
            Angular's new render loops work with signals as long as the input stays pure.
        -->
        @for (movie of movies(); track movie.id; let idx = $index) {
          <a
            class="ui-grid-list-item"
            [routerLink]="['/detail/movie', movie.id]"
            [attr.data-uf]="'movie-' + idx"
          >
            <!--
              **🚀 Perf Tip for LCP:**
              Prefer the native HTML attribute loading="lazy" instead of an extra directive.
              This cuts bootstrap and template evaluation cost.
            -->
            <img
              [ngSrc]="movie.imgSrc"
              [ngSrcset]="movie.imgSrcset"
              [sizes]="movie.imgSizes"
              [priority]="idx < numPriority()"
              class="aspectRatio-2-3 gradient"
              [width]="movie.imgWidth"
              [height]="movie.imgHeight"
              alt="poster movie"
              [title]="movie.title"
            />
            <div class="movies-list--details">
              <h3 class="movies-list--details-title">
                {{ movie.title }}
              </h3>
              <ui-star-rating [rating]="movie.vote_average" />
            </div>
          </a>
        }
        <!-- If this element is visible in the viewport the paginate event fires -->
        <div (elementVisibility)="onVisible($event)"></div>
      </ui-grid-list>
    } @else {
      <div style="display: flex; align-items: center;">
        <span style="font-size: 1.5rem">No results</span>
        <fast-svg name="sad" />
      </div>
    }
  `,
  styleUrl: './movie-list.component.scss',
})
export class MovieListComponent {
  readonly movies = input.required<Movie[]>();
  readonly withImgPriority = input(2);

  protected readonly numPriority = computed(() => this.withImgPriority() || 0);

  // if no movies are given we don't need to render nor listen for the infinite scroll trigger
  protected readonly moviesListVisible = computed(() => this.movies().length > 0);

  readonly paginate = output<void>();

  // emit paginate event only if the trigger element became visible
  protected onVisible(visible: boolean) {
    if (visible) {
      this.paginate.emit();
    }
  }
}
