import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { renderApplication } from '@angular/platform-server';
import { App } from './app/app';
import { config } from './app/app.config.server';
import { TMDB_READ_ACCESS_TOKEN } from './app/data-access/api/tmdb-server.interceptor';

export interface RenderOptions {
  /** The page to render. */
  url: string;
  /** The contents of the built `index.html`, rendered into. */
  document: string;
  /** The app's TMDB token, for the requests made while rendering. */
  tmdbReadAccessToken: string;
}

/**
 * Renders a page to HTML.
 *
 * `allowedHosts` has to list every hostname the Worker answers for — Angular's
 * SSR host guard rejects any request whose `host` header isn't listed with
 * NG05706.
 */
export default function render({
  url,
  document,
  tmdbReadAccessToken,
}: RenderOptions): Promise<string> {
  return renderApplication(
    (context: BootstrapContext) => bootstrapApplication(App, config, context),
    {
      document,
      url,
      allowedHosts: ['localhost', 'angular-ssr-cloudflare.toholderandrews-4c2.workers.dev'],
      platformProviders: [{ provide: TMDB_READ_ACCESS_TOKEN, useValue: tmdbReadAccessToken }],
    },
  );
}
