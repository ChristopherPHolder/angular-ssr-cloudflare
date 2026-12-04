/** How long a rendered page is served from KV before it is rendered again. */
const TTL_SECONDS = 300;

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
export class PageCache {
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

export function htmlResponse(html: string, cache: 'HIT' | 'MISS' | 'BYPASS'): Response {
  return new Response(html, {
    headers: {
      'content-type': 'text/html;charset=utf-8',
      'x-cache': cache,
    },
  });
}
