import { Observable, shareReplay } from 'rxjs';

/**
 * Wraps a request whose result does not change while the app runs (genres,
 * languages, menu items, app config) so it is sent at most once.
 *
 * The first call starts the request; every later call, from any subscriber,
 * gets the same observable and replays the last response instead of sending
 * the request again. `shareReplay(1)` keeps the source subscribed after its
 * subscribers leave, which is what we want for data that never goes stale.
 *
 * @example
 * readonly getGenresCached = staticRequest(() => this.http.get(url));
 */
export function staticRequest<T>(request: () => Observable<T>): () => Observable<T> {
  let cached: Observable<T> | undefined;

  return () => {
    if (!cached) {
      cached = request().pipe(shareReplay(1));
    }

    return cached;
  };
}
