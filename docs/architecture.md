# Architecture

How a request becomes a rendered page, how the app reaches TMDB without
exposing its token, and how the build produces both halves. For running and
deploying it, see [Setup](setup.md).

- [Serving a request](#serving-a-request)
- [The page cache](#the-page-cache)
- [Rendering](#rendering)
- [TMDB access](#tmdb-access)
- [The build](#the-build)

## Serving a request

```mermaid
flowchart TD
    req(["Request"]) --> assets{"Exact file in<br/>dist/client?"}
    assets -- yes --> static["Served by the asset worker;<br/>the Worker never runs"]
    assets -- no --> worker["src/worker.ts"]
    worker --> api{"Path under<br/>/api/tmdb/?"}
    api -- yes --> proxy["Proxied to api.themoviedb.org"]
    api -- no --> dev{"vite dev?"}
    dev -- yes --> render1["Render"] --> bypass(["x-cache: BYPASS"])
    dev -- no --> kv{"In PAGE_CACHE?"}
    kv -- fresh --> hit(["x-cache: HIT"])
    kv -- stale --> stale(["x-cache: STALE,<br/>re-rendered in the background"])
    kv -- missing --> render2["Render, then store"] --> miss(["x-cache: MISS"])
```

1. **Static assets first.** Cloudflare's asset worker answers any request for
   an exact file in `dist/client` (scripts, styles, `/assets/*`,
   `/favicon.ico`) without invoking the Worker. `assets.html_handling: "none"`
   in [`wrangler.jsonc`](../wrangler.jsonc) is what keeps it from answering `/`
   and other navigations with the unrendered `index.html`.
2. **TMDB proxy.** Anything under `/api/tmdb/` is forwarded to TMDB; see
   [TMDB access](#tmdb-access).
3. **Pages.** Everything else is a page. In production it comes from the page
   cache when it can and is rendered when it can't. In `vite dev` the cache is
   skipped: the template carries Vite's dev transforms, and every edit has to
   show on the next reload.

Every page response carries an `x-cache` header saying which path served it,
so `curl -sI <url> | grep x-cache` tells you whether a page was cached.

## The page cache

Rendered pages are stored in Workers KV under the `PAGE_CACHE` binding by
`PageCache` in [`src/worker.ts`](../src/worker.ts). It is stale-while-revalidate:

| Age of the cached page   | Response                                                 |
| ------------------------ | -------------------------------------------------------- |
| Under 5 minutes          | `HIT`: served as is                                      |
| 5 minutes to 65 minutes  | `STALE`: served as is, and re-rendered in the background |
| Older, or never rendered | `MISS`: rendered while the visitor waits, then stored    |

A key looks like `<version id>:<country>:<path and query>`:

- **Version id.** Each page names the hashed bundles of the build that rendered
  it, and those are gone after the next deploy. Scoping keys to the deployed
  version (`CF_VERSION_METADATA`) makes every deploy start from an empty cache
  instead of serving pages that point at missing scripts. It is also why every
  Preview can share one namespace.
- **Country.** Movie lists are localised with TMDB's `region` parameter, so a
  page renders once per country. Cloudflare's `XX` (unknown) and `T1` (Tor)
  count as no country and share a `-` entry.
- **Path and query.** Each distinct URL is its own entry.

Pages don't vary by visitor beyond that. Sign-in state lives in the browser's
`localStorage`, never in a cookie the Worker sees, so the server always renders
the signed-out page and the browser fills in the account UI after hydration.

KV keeps each entry for 65 minutes, then drops it. The free plan allows 1,000
KV writes a day, and every `MISS` and `STALE` is a write, which is why there is
no cron warming the cache: `triggers.crons` in `wrangler.jsonc` is empty on
purpose, so a deploy also removes any schedule left from before.

## Rendering

There is no `@angular/ssr` here: `vite-plugin-ngp` doesn't support
`AngularAppEngine`, per-route render modes or the app shell. The server side is
a single function, `render()` in [`src/main.server.ts`](../src/main.server.ts),
which the Worker calls with:

| Option                | From                                              |
| --------------------- | ------------------------------------------------- |
| `url`                 | The request URL                                   |
| `document`            | `/index.html`, read from the `ASSETS` binding     |
| `region`              | `request.cf.country`, filtered as described above |
| `tmdbReadAccessToken` | The `TMDB_READ_ACCESS_TOKEN` secret               |

`render()` calls `renderApplication` from `@angular/platform-server` with the
browser config plus the server overrides in
[`app.config.server.ts`](../src/app/app.config.server.ts). One consequence of
rendering this way: a router `redirectTo` renders the target page in place
rather than answering with a 302.

`allowedHosts` lists every hostname the Worker answers for. Angular rejects any
other `Host` header with `NG05706`, as a defence against server-side request
forgery. The `*.chris-holder.workers.dev` entry covers Previews; Angular matches
it as a suffix including the leading dot, so it doesn't open up `workers.dev`
at large.

### Server-only overrides

Some browser defaults don't work in `workerd`, which has no `window` and no
filesystem:

- **Icons.** `ngx-fast-svg` normally fetches icons over HTTP and reads `window`
  in its constructor. On the server, `ServerSvgLoadStrategy` resolves icon names
  against [`renderer/svg-icons.ts`](../src/app/renderer/svg-icons.ts), which
  inlines each SVG into the server bundle with Vite's `?raw` import. The real
  `<svg>` is in the HTML, and the client hydrates it with no request. A new icon
  needs an entry there, or it renders as a placeholder on the server.
- **rx-angular strategies.** The concurrent strategies schedule change detection
  with `requestAnimationFrame` and `postMessage`, which never flush
  deterministically during SSR, so views fell back to their loading templates
  on hydration. [`rx-server-render-strategy.ts`](../src/app/rx-server-render-strategy.ts)
  remaps every strategy to the synchronous `native` one on the server.

### Hydration

The client hydrates with event replay (`provideClientHydration(withEventReplay())`),
so clicks made before the bundle loads are replayed afterwards. The visitor's
region is handed from server to browser in the transfer state
([`visitor-region.ts`](../src/app/data-access/api/visitor-region.ts)), so both
sides request the same lists and nothing changes on hydration.

## TMDB access

The app calls TMDB through the same-origin path `/api/tmdb` (`TMDB_PROXY_PATH`
in [`base-urls.constant.ts`](../src/app/data-access/api/resources/internal/base-urls.constant.ts)).
Who signs the request depends on where it runs and who is signed in:

| Caller                  | Route                                                                     | Signed with                    |
| ----------------------- | ------------------------------------------------------------------------- | ------------------------------ |
| Server, while rendering | `tmdbServerInterceptor` rewrites the URL to `api.themoviedb.org` directly | The app's token                |
| Browser, signed out     | `/api/tmdb/*` → the Worker's proxy → TMDB                                 | The app's token, by the Worker |
| Browser, signed in      | `/api/tmdb/*` → the Worker's proxy → TMDB                                 | The user's own token           |

The app's token, `TMDB_READ_ACCESS_TOKEN`, is only ever in the Worker: it's a
secret, provided to the render through an injection token, and never serialised
into the page.

Signing in uses TMDB's v4 user authentication
([`auth.effects.ts`](../src/app/auth/auth.effects.ts)):

1. The app asks TMDB for a request token and sends the user to
   `themoviedb.org/auth/access` to approve it.
2. TMDB redirects back to the app, which exchanges the approved request token
   for a user access token and account id, and keeps both in `localStorage`.
3. From then on `tmdbUserAccessInterceptor` adds the user's token to each
   request, and the Worker's proxy forwards it instead of the app's.

Account features (lists: create, edit, delete) act with the user's token, so
they work for whatever the user approved; the app's token only needs read
access.

## The build

[`vite.config.ts`](../vite.config.ts) wires two plugins together:

- **`ngp`** (`@push-based/vite-plugin-ngp`) compiles Angular for both entries:
  `src/main.ts` for the browser and `src/worker.ts` for the server. Its own
  `ssr` option stays off: it would bring a Node render middleware and its own
  output layout. ngp still picks the server compiler for the Worker, because it
  keys off the environment's consumer.
- **`cloudflare`** (`@cloudflare/vite-plugin`) owns the `ssr` environment
  (`viteEnvironment: { name: 'ssr' }`) and runs it in `workerd`, in development
  as well as in `vp preview`.

Both are wrapped in `lazyPlugins`, so `vp check`, `vp lint` and `vp fmt` read
the static config without loading the Angular compiler or `workerd`.

`vp build` writes:

| Output                   | Contents                                                                        |
| ------------------------ | ------------------------------------------------------------------------------- |
| `dist/client/`           | Browser bundles, styles, `index.html` and everything in `public/`               |
| `dist/ssr/`              | The Worker bundle                                                               |
| `dist/ssr/wrangler.json` | The deploy config: `wrangler.jsonc` with `main` and `assets.directory` resolved |

`wrangler deploy` and `wrangler preview` pick up the generated config through
`.wrangler/deploy/config.json`, which the plugin writes alongside it.

The build also enforces budgets: 500 kB warning / 1 MB error for the initial
bundle, and 4 kB / 8 kB for any component stylesheet.
