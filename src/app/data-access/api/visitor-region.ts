import {
  EnvironmentProviders,
  inject,
  InjectionToken,
  makeStateKey,
  provideAppInitializer,
  TransferState,
} from '@angular/core';

const VISITOR_REGION_KEY = makeStateKey<string | null>('visitorRegion');

/**
 * The visitor's country (ISO 3166-1 alpha-2), as Cloudflare reports it to the
 * Worker, or `null` when it is unknown. Provided by the Worker during SSR only.
 */
export const SERVER_VISITOR_REGION = new InjectionToken<string | null>('SERVER_VISITOR_REGION');

/**
 * Hands the visitor's region from the server to the browser in the transfer
 * state, so both render the same lists and nothing changes on hydration.
 */
export function provideVisitorRegionTransfer(): EnvironmentProviders {
  return provideAppInitializer(() => {
    const region = inject(SERVER_VISITOR_REGION, { optional: true }) ?? null;

    inject(TransferState).set(VISITOR_REGION_KEY, region);
  });
}

/** The visitor's region, for TMDB's `region` parameter. */
export function injectVisitorRegion(): string | null {
  return inject(TransferState).get(VISITOR_REGION_KEY, null);
}
