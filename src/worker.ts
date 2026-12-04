import {
  TMDB_ORIGIN,
  TMDB_PROXY_PATH,
} from './app/data-access/api/resources/internal/base-urls.constant';
import render from './main.server';

/** How long a cached page is served as it is. */
const FRESH_SECONDS = 300;

/**
 * How much longer a cached page is still served once it is no longer fresh,
 * while a new copy renders in the background. After that it is dropped, and
 * the next visitor waits for a render.
 */
const STALE_SECONDS = 3600;

/**
 * The most-visited pages, rendered on a schedule (see `triggers` in
 * `wrangler.jsonc`) so they never go cold.
 */
const WARM_PATHS = [
  '/',
  '/list/category/popular',
  '/list/category/top_rated',
  '/list/category/upcoming',
];

/**
 * The countries `WARM_PATHS` are rendered for. Pages are cached per country,
 * so each one has its own copy to keep warm.
 */
const WARM_REGIONS = ['US', 'GB', 'DE'];

/** A page as it is rendered and cached: one URL renders once per country. */
interface Page {
  url: string;
  /** The visitor's country, or `null` when Cloudflare doesn't know it. */
  region: string | null;
}

/**
 * Cloudflare Worker entry.
 *
 * Static assets are served by the asset worker before a request reaches here,
 * so everything that arrives is either a TMDB API call, which is proxied, or a
 * page request. Pages are rendered into the built `index.html` for the
 * visitor's country and cached in KV. A cached page is served as it is while fresh; once stale it is still
 * served, but re-rendered in the background for the next visitor.
 *
 * A Cron Trigger also renders `WARM_PATHS` for each of `WARM_REGIONS` into the
 * cache ahead of time, so
 * the first visitors after a deploy or a quiet spell don't wait for a render.
 *
 * In `vite dev` the cache is skipped: the template carries Vite's dev
 * transforms and every edit has to show up on the next reload.
 */
export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname.startsWith(`${TMDB_PROXY_PATH}/`)) {
      return proxyTmdb(request, env);
    }

    const page: Page = { url: request.url, region: visitorRegion(request.cf) };

    if (import.meta.env.DEV) {
      return htmlResponse(await renderPage(page, env), 'BYPASS');
    }

    const cache = new PageCache(env.PAGE_CACHE, env.CF_VERSION_METADATA.id);
    const cached = await cache.match(page);

    if (cached && !cached.stale) {
      return htmlResponse(cached.html, 'HIT');
    }

    if (cached) {
      ctx.waitUntil(renderPage(page, env).then((html) => cache.put(page, html)));

      return htmlResponse(cached.html, 'STALE');
    }

    const html = await renderPage(page, env);
    ctx.waitUntil(cache.put(page, html));

    return htmlResponse(html, 'MISS');
  },

  async scheduled(_controller, env) {
    if (import.meta.env.DEV) {
      return;
    }

    const cache = new PageCache(env.PAGE_CACHE, env.CF_VERSION_METADATA.id);

    // A cron run has no incoming request, so pages render against the public
    // origin, which Angular's `allowedHosts` has to accept.
    const pages = WARM_REGIONS.flatMap((region) =>
      WARM_PATHS.map((path): Page => ({ url: new URL(path, env.PUBLIC_ORIGIN).href, region })),
    );

    const results = await Promise.allSettled(
      pages.map(async (page) => cache.put(page, await renderPage(page, env))),
    );

    const failures = results.filter((result) => result.status === 'rejected');

    if (failures.length > 0) {
      throw new AggregateError(
        failures.map((failure) => failure.reason),
        `${failures.length} of ${pages.length} pages could not be pre-rendered`,
      );
    }
  },
} satisfies ExportedHandler<Env>;

/**
 * The visitor's country, as Cloudflare reports it. `XX` (unknown) and `T1`
 * (Tor) aren't countries, so they count as no region.
 */
function visitorRegion(cf: IncomingRequestCfProperties | undefined): string | null {
  const country: string | undefined = cf?.country;

  return country && country !== 'XX' && country !== 'T1' ? country : null;
}

async function renderPage(page: Page, env: Env): Promise<string> {
  const template = await env.ASSETS.fetch(new URL('/index.html', page.url));

  if (!template.ok) {
    throw new Error(`index.html could not be loaded: ${template.status}`);
  }

  return render({
    url: page.url,
    region: page.region,
    document: await template.text(),
    tmdbReadAccessToken: env.TMDB_READ_ACCESS_TOKEN,
  });
}

/**
 * Forwards a request for `TMDB_PROXY_PATH` to TMDB.
 *
 * A signed-in user's request already carries their own token. Every other
 * request is signed with the app's token, which stays a Worker secret.
 */
function proxyTmdb(request: Request, env: Env): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const target = new URL(pathname.slice(TMDB_PROXY_PATH.length) + search, TMDB_ORIGIN);

  const headers = new Headers({
    authorization: request.headers.get('authorization') ?? `Bearer ${env.TMDB_READ_ACCESS_TOKEN}`,
    'content-type': request.headers.get('content-type') ?? 'application/json;charset=utf-8',
  });

  return fetch(target, { method: request.method, headers, body: request.body });
}

/**
 * Rendered pages, stored in Workers KV.
 *
 * The output is the same for every visitor from the same country (sign-in state
 * lives in the browser's `localStorage`), so a page is keyed by its URL and the
 * visitor's region.
 *
 * Each page is stored with the time it was rendered, which decides whether it
 * is still fresh. KV drops it once it is past its stale window too.
 *
 * Keys are also scoped to the Worker version. A page names the hashed bundles
 * of the build that rendered it, and those are gone after the next deploy;
 * scoping by version makes every deploy start from an empty cache.
 */
interface CachedPage {
  html: string;
  /** Past its fresh window: serve it, but render a new copy. */
  stale: boolean;
}

interface PageMetadata {
  /** When the page was rendered, in milliseconds since the epoch. */
  renderedAt: number;
}

class PageCache {
  readonly #store: KVNamespace;
  readonly #version: string;

  constructor(store: KVNamespace, version: string) {
    this.#store = store;
    this.#version = version;
  }

  async match(page: Page): Promise<CachedPage | undefined> {
    const { value, metadata } = await this.#store.getWithMetadata<PageMetadata>(this.#key(page));

    if (value === null || metadata === null) {
      return undefined;
    }

    const ageSeconds = (Date.now() - metadata.renderedAt) / 1000;

    return { html: value, stale: ageSeconds > FRESH_SECONDS };
  }

  async put(page: Page, html: string): Promise<void> {
    await this.#store.put(this.#key(page), html, {
      expirationTtl: FRESH_SECONDS + STALE_SECONDS,
      metadata: { renderedAt: Date.now() } satisfies PageMetadata,
    });
  }

  #key(page: Page): string {
    const { pathname, search } = new URL(page.url);

    return `${this.#version}:${page.region ?? '-'}:${pathname}${search}`;
  }
}

function htmlResponse(html: string, cache: 'HIT' | 'STALE' | 'MISS' | 'BYPASS'): Response {
  return new Response(html, {
    headers: {
      'content-type': 'text/html;charset=utf-8',
      'x-cache': cache,
    },
  });
}
