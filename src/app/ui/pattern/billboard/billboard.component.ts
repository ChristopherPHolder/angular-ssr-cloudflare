import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TMDBMovieModel } from '../../../data-access/api/model/movie.model';

/**
 * TMDB backdrop widths, in pixels, offered to the browser through `srcset`.
 * The image loader turns each into a `/t/p/w{width}` URL.
 */
const BACKDROP_WIDTHS = '300w, 780w, 1280w';

/**
 * How wide the billboard is drawn. On desktop the side navigation (25rem)
 * takes its share of the viewport; below that the billboard is full width.
 */
const BACKDROP_SIZES = '(min-width: 1298px) calc(100vw - 25rem), 100vw';

/**
 * The featured movie at the top of a list: a wide backdrop with the title,
 * year, rating and synopsis laid over it, and a link to the detail page.
 *
 * The backdrop is the page's largest image, so it loads with `priority`.
 * The server then renders a preload for it and the browser fetches it at high
 * priority, which keeps it from delaying LCP.
 */
@Component({
  imports: [NgOptimizedImage, RouterLink],
  selector: 'ui-billboard',
  template: `
    @if (imagePath(); as path) {
      <img
        class="billboard-backdrop"
        [ngSrc]="path"
        [ngSrcset]="backdropWidths"
        [sizes]="backdropSizes"
        fill
        priority
        alt=""
      />
    }
    <div class="billboard-copy">
      @if (kicker(); as kicker) {
        <p class="billboard-kicker">{{ kicker }}</p>
      }
      <h2 class="billboard-title" data-uf="billboard-title">{{ movie().title }}</h2>
      <p class="billboard-meta">
        @if (releaseYear(); as year) {
          <span>{{ year }}</span>
        }
        @if (rating(); as rating) {
          <span>
            <span aria-hidden="true">★</span>
            {{ rating }}
            <span class="sr-only">out of 10</span>
          </span>
        }
      </p>
      @if (movie().overview; as overview) {
        <p class="billboard-overview">{{ overview }}</p>
      }
      <a
        class="billboard-cta"
        data-uf="billboard-cta"
        [routerLink]="['/detail/movie', movie().id]"
        [attr.aria-label]="'More info about ' + movie().title"
      >
        More info
      </a>
    </div>
  `,
  styleUrl: './billboard.component.scss',
})
export class BillboardComponent {
  /** The movie to feature. */
  readonly movie = input.required<TMDBMovieModel>();

  /** A short label above the title, e.g. "#1 in Popular". Hidden when empty. */
  readonly kicker = input('');

  protected readonly backdropWidths = BACKDROP_WIDTHS;
  protected readonly backdropSizes = BACKDROP_SIZES;

  /**
   * The backdrop is a landscape still. A few movies have none, so fall back
   * to the poster (cropped to fill), and to no image when both are missing.
   */
  protected readonly imagePath = computed(() => {
    const { backdrop_path, poster_path } = this.movie();
    return backdrop_path || poster_path || '';
  });

  /** `release_date` is `YYYY-MM-DD`, or empty for undated movies. */
  protected readonly releaseYear = computed(() => this.movie().release_date?.slice(0, 4) ?? '');

  /**
   * TMDB's average vote, out of 10, to one decimal place. Empty for movies
   * nobody has rated yet (most upcoming ones), rather than a misleading "0.0".
   */
  protected readonly rating = computed(() => {
    const { vote_average, vote_count } = this.movie();
    if (!vote_count) {
      return '';
    }
    return vote_average.toFixed(1);
  });
}
