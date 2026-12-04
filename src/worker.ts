import {
  TMDB_ORIGIN,
  TMDB_PROXY_PATH,
} from './app/data-access/api/resources/internal/base-urls.constant';
import render from './main.server';

/** How long a rendered page is served from KV before it is rendered again. */
const TTL_SECONDS = 300;

/**
 * Cloudflare Worker entry.
 *
 * Static assets are served by the asset worker before a request reaches here,
 * so everything that arrives is either a TMDB API call, which is proxied, or a
 * page request. Pages are served from KV when cached, and otherwise rendered
 * into the built `index.html` and cached on the way out.
 *
 * In `vite dev` the cache is skipped: the template carries Vite's dev
 * transforms and every edit has to show up on the next reload.
 */
export default {
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname.startsWith(`${TMDB_PROXY_PATH}/`)) {
      return proxyTmdb(request, env);
    }

    if (import.meta.env.DEV) {
      return htmlResponse(await renderPage(request, env), 'BYPASS');
    }

    const cache = new PageCache(env.PAGE_CACHE, env.CF_VERSION_METADATA.id);
    const cached = await cache.match(request);

    if (cached) {
      return cached;
    }

    const html = await renderPage(request, env);
    ctx.waitUntil(cache.put(request, html));

    return htmlResponse(html, 'MISS');
  },
} satisfies ExportedHandler<Env>;

async function renderPage(request: Request, env: Env): Promise<string> {
  const template = await env.ASSETS.fetch(new URL('/index.html', request.url));

  if (!template.ok) {
    throw new Error(`index.html could not be loaded: ${template.status}`);
  }

  return render({
    url: request.url,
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
 * The output is the same for every visitor (sign-in state lives in the
 * browser's `localStorage`), so a page is keyed by its URL alone.
 *
 * Keys are also scoped to the Worker version. A page names the hashed bundles
 * of the build that rendered it, and those are gone after the next deploy;
 * scoping by version makes every deploy start from an empty cache.
 */
class PageCache {
  readonly #store: KVNamespace;
  readonly #version: string;

  constructor(store: KVNamespace, version: string) {
    this.#store = store;
    this.#version = version;
  }

  async match(request: Request): Promise<Response | undefined> {
    const html = await this.#store.get(this.#key(request));

    return html === null ? undefined : htmlResponse(html, 'HIT');
  }

  async put(request: Request, html: string): Promise<void> {
    await this.#store.put(this.#key(request), html, { expirationTtl: TTL_SECONDS });
  }

  #key(request: Request): string {
    const { pathname, search } = new URL(request.url);

    return `${this.#version}:${pathname}${search}`;
  }
}

function htmlResponse(html: string, cache: 'HIT' | 'MISS' | 'BYPASS'): Response {
  return new Response(html, {
    headers: {
      'content-type': 'text/html;charset=utf-8',
      'x-cache': cache,
    },
  });
}
