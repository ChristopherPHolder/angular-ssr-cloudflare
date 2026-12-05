// @Notice: This information could get fetched from the TMDB API
import { ImageDimensions } from './image-dimensions.interface';
export const W44H66: ImageDimensions = {
  SIZE: '44w',
  WIDTH: 44,
  HEIGHT: 66,
} as const;
export const W92H138: ImageDimensions = {
  SIZE: '92w',
  WIDTH: 92,
  HEIGHT: 138,
} as const;

export const W154H205: ImageDimensions = {
  SIZE: '154w',
  WIDTH: 154,
  HEIGHT: 205,
} as const;
export const W185H278: ImageDimensions = {
  SIZE: '185w',
  WIDTH: 185,
  HEIGHT: 278,
} as const;
export const W300H450: ImageDimensions = {
  SIZE: '300w',
  WIDTH: 300,
  HEIGHT: 450,
} as const;

export const W500H282: ImageDimensions = {
  SIZE: '500w',
  WIDTH: 500,
  HEIGHT: 282,
} as const;

export const W780H1170: ImageDimensions = {
  SIZE: '780w',
  WIDTH: 780,
  HEIGHT: 1170,
} as const;

/**
 * `sizes` for a poster in `ui-grid-list`, matched to the grid's columns:
 * about 13vw per tile beside the desktop side navigation, 22vw on tablets and
 * three columns (31vw) on phones. Keeping this close to the real tile width
 * stops the browser from downloading a bigger poster than it draws.
 *
 * Lazy posters get `sizes="auto"` from `NgOptimizedImage` in front of this,
 * so browsers that support it use the laid-out width instead; this list is
 * what the eager posters and older browsers go by.
 */
export const POSTER_GRID_SIZES = '(min-width: 1298px) 13vw, (min-width: 600px) 22vw, 31vw';

/** TMDB poster widths offered for a poster in `ui-grid-list`. */
export const POSTER_GRID_SRCSET = '154w, 185w, 342w';
