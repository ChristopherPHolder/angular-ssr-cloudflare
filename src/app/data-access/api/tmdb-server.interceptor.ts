import { HttpInterceptorFn } from '@angular/common/http';
import { inject, InjectionToken } from '@angular/core';
import { TMDB_ORIGIN, TMDB_PROXY_PATH } from './resources/internal/base-urls.constant';

/**
 * The app's TMDB read access token. Provided by the Worker during SSR only, so
 * it never reaches the browser.
 */
export const TMDB_READ_ACCESS_TOKEN = new InjectionToken<string>('TMDB_READ_ACCESS_TOKEN');

/**
 * During SSR there is no proxy to go through, so requests for `TMDB_PROXY_PATH`
 * go straight to TMDB, signed with the app's token.
 *
 * In the browser the token isn't provided and requests pass through untouched:
 * the Worker proxies and signs them instead.
 */
export const tmdbServerInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(TMDB_READ_ACCESS_TOKEN, { optional: true });

  if (!token || !req.url.startsWith(`${TMDB_PROXY_PATH}/`)) {
    return next(req);
  }

  return next(
    req.clone({
      url: TMDB_ORIGIN + req.url.slice(TMDB_PROXY_PATH.length),
      setHeaders: { Authorization: `Bearer ${token}` },
    }),
  );
};
