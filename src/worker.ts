import render from './main.server';
import { htmlResponse, PageCache } from './page-cache';

/**
 * Cloudflare Worker entry.
 *
 * Static assets are served by the asset worker before a request reaches here,
 * so everything that arrives is a page request. Pages are served from KV when
 * cached, and otherwise rendered into the built `index.html` and cached on the
 * way out.
 *
 * In `vite dev` the cache is skipped: the template carries Vite's dev
 * transforms and every edit has to show up on the next reload.
 */
export default {
  async fetch(request, env, ctx) {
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

  return render(request.url, await template.text());
}
