import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { renderApplication } from '@angular/platform-server';
import { App } from './app/app';
import { config } from './app/app.config.server';
import { TMDB_READ_ACCESS_TOKEN } from './app/data-access/api/tmdb-server.interceptor';
import { SERVER_VISITOR_REGION } from './app/data-access/api/visitor-region';

export interface RenderOptions {
  /** The page to render. */
  url: string;
  /** The contents of the built `index.html`, rendered into. */
  document: string;
  /** The visitor's country, which localises the movie lists, if known. */
  region: string | null;
  /** The app's TMDB token, for the requests made while rendering. */
  tmdbReadAccessToken: string;
}

/**
 * Renders a page to HTML.
 *
 * `allowedHosts` has to list every hostname the Worker answers for — Angular's
 * SSR host guard rejects any request whose `host` header isn't listed with
 * NG05706.
 *
 * The `*.` entry covers Previews, which are served from
 * `<preview>-angular-ssr-cloudflare.chris-holder.workers.dev`. Angular
 * matches it as a suffix including the leading dot, so it is scoped to this
 * account's subdomain and does not open up `workers.dev` at large.
 */
export default function render({
  url,
  document,
  region,
  tmdbReadAccessToken,
}: RenderOptions): Promise<string> {
  return renderApplication(
    (context: BootstrapContext) => bootstrapApplication(App, config, context),
    {
      document,
      url,
      allowedHosts: [
        'localhost',
        'angular-ssr-cloudflare.chris-holder.workers.dev',
        '*.chris-holder.workers.dev',
      ],
      platformProviders: [
        { provide: TMDB_READ_ACCESS_TOKEN, useValue: tmdbReadAccessToken },
        { provide: SERVER_VISITOR_REGION, useValue: region },
      ],
    },
  );
}
