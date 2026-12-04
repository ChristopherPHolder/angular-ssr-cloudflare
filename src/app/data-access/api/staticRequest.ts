import { Observable, shareReplay } from 'rxjs';

/**
 * used for single requests which needs to be fetched only one time and afterwards it is enough to replay e.g. languages, menu items, dynamic app configs, etc.
 * @param fn
 */
export function staticRequest<T>(fn: () => Observable<T>): () => Observable<T> {
  let cached: Observable<T> | undefined;
  return () => (cached ??= fn().pipe(shareReplay(1)));
}
