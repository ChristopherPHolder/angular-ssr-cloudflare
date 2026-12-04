import { Component, computed, input } from '@angular/core';

const range = 10;
const numStars = 5;

@Component({
  selector: 'ui-star-rating',
  template: `
    <span class="tooltip">
      {{ tooltipText() }}
    </span>
    <div class="stars">
      @for (fill of stars(); track $index) {
        <span
          class="star"
          [class]="{
            'star-half': fill === 0,
            'star-empty': fill === -1,
          }"
          >★</span
        >
      }
    </div>
    @if (showRating()) {
      <div class="rating-value">{{ displayedRating() }}</div>
    }
  `,
  styleUrls: ['star-rating.component.scss', '../../component/tooltip/_tooltip.scss'],
})
export class StarRatingComponent {
  readonly rating = input.required<number>();
  readonly showRating = input(false);

  protected readonly displayedRating = computed(() => this.rating() || 0);

  protected readonly tooltipText = computed(() => `${this.displayedRating()} average rating`);

  protected readonly stars = computed(() => {
    const scaledRating = this.displayedRating() / (range / numStars);
    const full = Math.floor(scaledRating);
    const half = scaledRating % 1 > 0.5 ? 1 : 0;
    const empty = numStars - full - half;
    return [
      ...Array.from({ length: full }, () => 1),
      ...Array.from({ length: half }, () => 0),
      ...Array.from({ length: empty }, () => -1),
    ];
  });
}
