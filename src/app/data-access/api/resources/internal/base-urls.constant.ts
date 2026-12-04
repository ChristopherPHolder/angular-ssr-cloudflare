/** Where TMDB's API lives. Only the Worker and SSR talk to it directly. */
export const TMDB_ORIGIN = 'https://api.themoviedb.org';

/**
 * The same-origin path the app calls TMDB through. In the browser the Worker
 * proxies it to `TMDB_ORIGIN` (see `src/worker.ts`); during SSR it is rewritten
 * to TMDB directly (see `tmdbServerInterceptor`).
 */
export const TMDB_PROXY_PATH = '/api/tmdb';

export const baseUrlApiV3 = `${TMDB_PROXY_PATH}/3`;
export const baseUrlApiV4 = `${TMDB_PROXY_PATH}/4`;
