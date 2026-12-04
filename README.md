# Angular SSR on Cloudflare Workers

A real Angular application — a TMDB-backed movie browser — server-side rendered
on the Cloudflare Workers runtime, with no Node.js compatibility layer.

**🌐 Live: <https://angular-ssr-cloudflare.chris-holder.workers.dev>**

Most Angular SSR guides target a Node server. This repo takes the other path:
Angular compiled by Vite and rendered inside `workerd`, with static assets served
by Cloudflare's `ASSETS` binding and only the misses falling through to the
rendering Worker.

## Why this repo exists

Running Angular SSR on Workers means giving up everything the Node build takes
for granted — no `fs`, no `window`, no Node globals — and the failures show up at
runtime, in the edge, not at build time. This repo is the worked example: a
non-trivial app (lazy routes, rx-angular state, HTTP interceptors, hydration with
event replay) taken all the way to a deployed Worker, with each workaround
documented where it lives in the code.

## What the app does

A movie discovery app on top of [The Movie Database](https://www.themoviedb.org/) API:

- **Discover** — popular, top-rated and upcoming lists, plus browsing by genre
- **Search** — full-text movie search
- **Detail pages** — movies, cast and crew, and person filmographies
- **Account** — TMDB lists: view, create, and edit their contents

Every route is server-rendered and hydrated on the client with event replay.

## Stack

| Concern   | Choice                                                                                                     |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| Framework | Angular 22 (standalone, zoneless, signal-based APIs)                                                       |
| Build     | Vite 8 + [`@push-based/vite-plugin-ngp`](https://push-based.github.io/vite-plugin-ngp/)                    |
| SSR       | `@angular/platform-server`, rendered in `workerd`                                                          |
| Host      | Cloudflare Workers via [`@cloudflare/vite-plugin`](https://developers.cloudflare.com/workers/vite-plugin/) |
| State     | Signals in components; [`@rx-angular/state`](https://www.rx-angular.io/) for domain state and adapters     |
| Icons     | [`@push-based/ngx-fast-svg`](https://github.com/push-based/ngx-fast-svg)                                   |
| Data      | TMDB REST API (v3 + v4)                                                                                    |
| Tooling   | [Vite+](https://viteplus.dev/) (Vite, Oxlint, Oxfmt), Wrangler                                             |

### A note on the Angular version

`vite-plugin-ngp` compiles Angular with **ngp**, Angular's Rust-and-TypeScript
preprocessor, and the plugin carries its own build of it made from a specific
Angular commit. ngp uses internals of `@angular/compiler` that change between
minors, so the plugin accepts Angular `>=22.3.0-rc.0 <22.4.0` and every
`@angular/*` package is held to `~22.3.x`. Moving to the next Angular minor
waits on a plugin release that supports it.

TypeScript is held to `~6.0` for the same reason: Angular 22.3's compiler only
accepts `>=6.0 <6.1`.

### Known `npm audit` findings

`npm audit` reports `minimatch` ReDoS advisories. They come from `ng-morph`,
which `@rx-angular/cdk` and `@rx-angular/state` depend on for their schematics.
It only runs at build time and never reaches the browser or Worker bundles;
the fix needs an `ng-morph` release from upstream.

## Getting started

Requires Node.js 26 (pinned in `.node-version`) and npm 12. The
[Vite+ global CLI](https://viteplus.dev/guide/) (`vp`) is optional: the local
`vite-plus` package provides it through the npm scripts, and with the global CLI
installed `vp` picks up the pinned Node.js and npm by itself.

npm 12 blocks dependency install scripts unless `allowScripts` in
`package.json` approves them. Only `esbuild` and `workerd` are approved; both
only verify the platform binary they already get from an optional dependency.

```bash
npm install
npm run dev
```

The dev server runs on <http://localhost:4200/>. Your Worker runs in `workerd`,
so SSR in development behaves the way it does in production. Template, stylesheet
and inline-style edits update in place; other edits reload the page.

### TMDB credentials

The app's TMDB read access token is a Worker secret, `TMDB_READ_ACCESS_TOKEN`,
and never reaches the browser: the browser calls TMDB through the Worker at
`/api/tmdb`, and server-side rendering calls TMDB directly. Copy the example and
fill in your v4 read access token from
[TMDB → Settings → API](https://www.themoviedb.org/settings/api):

```bash
cp .dev.vars.example .dev.vars
```

For deploys, store it once for production and once for Previews, which don't
inherit production's secrets:

```bash
npx wrangler secret put TMDB_READ_ACCESS_TOKEN
npx wrangler preview base-config secret put TMDB_READ_ACCESS_TOKEN
```

Wrangler refuses to deploy either one while the secret is missing.

Account features (creating and editing lists) need a TMDB v4 read access token
with write scope.

## Running it like production

The dev server already runs the Worker in `workerd`. To exercise the _built_
output as it will be deployed:

```bash
npm run build
npm run preview
```

`build` writes `dist/` (`dist/client` for assets, `dist/ssr` for the Worker), and
`preview` serves it through the same runtime Cloudflare runs in production.

## Bundle output

A lazy-routed Angular app splits into a lot of chunks, and how many of them the
browser has to fetch before the app runs is a build-tool decision rather than an
application one.

This repo previously ran [`@rx-angular/rebundle`](https://www.rx-angular.io/docs/packages/rebundle)
to fix that for esbuild, whose code splitting optimises for the least code per
entry point and leaves a long tail of tiny initial chunks. rebundle is an esbuild
plugin and does not apply to Rolldown, so it came out with the Angular CLI.

Rolldown does not produce esbuild's long tail, but it does not consolidate to a
single file either:

| Production build        | `ng build` + rebundle | `vite build` |
| ----------------------- | --------------------- | ------------ |
| Initial JS requests     | 1                     | 16           |
| Initial transfer (gzip) | 113 kB                | 118 kB       |
| Browser JS/CSS files    | 35                    | 46           |

Same bytes, more requests. On HTTP/2 those 16 modules are preloaded from one
connection, so this is a different trade-off rather than a straight regression —
but if it shows up in field data, `build.rolldownOptions.output.advancedChunks`
in [`vite.config.ts`](vite.config.ts) is where to consolidate them.

## Deploying

Merging to `main` deploys to production. Any branch can also get a Preview of
its own, which is deleted 24 hours after its last deploy.

| Trigger                 | Workflow                                                       | Result                                               |
| ----------------------- | -------------------------------------------------------------- | ---------------------------------------------------- |
| Push to `main`          | [`deploy.yml`](.github/workflows/deploy.yml)                   | `wrangler deploy` to production                      |
| Run by hand on a branch | [`preview.yml`](.github/workflows/preview.yml)                 | `wrangler preview`, URL in the run summary           |
| Hourly                  | [`preview-cleanup.yml`](.github/workflows/preview-cleanup.yml) | Previews last deployed over 24 hours ago are deleted |

To get a Preview, open **Actions → Preview → Run workflow** and pick the
branch, or:

```bash
gh workflow run preview.yml --ref <branch>
```

The Preview is named after the branch (`feat/Contact_Sheet` becomes
`feat-contact-sheet`) and served from
`https://<name>-angular-ssr-cloudflare.chris-holder.workers.dev`. Running it again
on the same branch updates that Preview and restarts its 24 hours.

These are Cloudflare [Previews](https://developers.cloudflare.com/workers/previews/),
not Version URLs, which run against production's resources. Previews inherit no
bindings, so the `previews` block in [`wrangler.jsonc`](wrangler.jsonc) repeats
them, with `PAGE_CACHE` on a KV namespace of its own. Both deploy workflows curl
the deployed URL afterwards, so an SSR failure behind a green build still fails
the run.

### Repository secrets

```bash
gh secret set CLOUDFLARE_API_TOKEN   # "Edit Cloudflare Workers" template
gh secret set CLOUDFLARE_ACCOUNT_ID
```

The token has to come from the account that owns the Worker. The template
includes Workers KV Storage: Edit, which the first deploy needs to provision
`PAGE_CACHE`.

### Deploying by hand

```bash
npx wrangler login
npm run deploy
```

`vp build` writes a deployment config to `dist/ssr/wrangler.json`, derived from
[`wrangler.jsonc`](wrangler.jsonc), with `assets.directory` pointed at the client
build for you.

Two settings in `wrangler.jsonc` matter:

- **`assets.binding: "ASSETS"`** — lets Cloudflare serve static files before the
  Worker is invoked, and lets the Worker read `/index.html` as the template it
  renders into.
- **`assets.html_handling: "none"`** — without it the asset server answers `/`
  with the unrendered `index.html` and the Worker never runs. With it, only exact
  file paths match an asset, so every navigation falls through to SSR.

> **Deploying under your own hostname?** Angular's SSR host guard rejects any
> request whose `Host` header isn't allow-listed. Add the new hostname to
> `allowedHosts` in [`src/main.server.ts`](src/main.server.ts) or every request
> will fail with `NG05706`. Preview hostnames are already covered by the
> `*.chris-holder.workers.dev` entry.

## Scripts

| Script               | What it does                                                     |
| -------------------- | ---------------------------------------------------------------- |
| `npm run dev`        | Dev server at `localhost:4200`, Worker running in `workerd`      |
| `npm run build`      | Production build into `dist/client` and `dist/ssr`               |
| `npm run preview`    | Serve the built Worker locally (run `build` first)               |
| `npm run check`      | `vp check --deny-warnings`: Oxfmt, Oxlint and a TypeScript check |
| `npm run deploy`     | Build, then deploy to Cloudflare Workers                         |
| `npm run cf-typegen` | Regenerate `worker-configuration.d.ts` from Wrangler bindings    |

With the global `vp` CLI the same commands are `vp dev`, `vp build`,
`vp preview` and `vp check`; `vp check --fix` formats and applies lint fixes.

`vp check` type-checks TypeScript only. Angular template type-checking runs as
part of both the dev server and `npm run build`, which fails on any error.

### How strict the checks are

- **TypeScript** runs in `strict` mode ([`tsconfig.json`](tsconfig.json)).
- **Templates** are checked with `strictTemplates` and `typeCheckHostBindings`.
  The build's template check is strict either way; having them in
  `angularCompilerOptions` makes the Angular Language Service in your editor
  report the same errors the build does.
- **Deprecated APIs fail the lint.** `typescript/no-deprecated` is an error in
  [`vite.config.ts`](vite.config.ts), so anything Angular, RxJS or another
  dependency marks `@deprecated` has to be replaced before `npm run check`
  passes. Upgrades that deprecate something surface here first.

A pre-commit hook (`.vite-hooks/pre-commit`, installed by `npm install`) runs
`vp check --fix` on staged files through `vp staged`.

## Project layout

```
index.html                         # Vite's entry: loads /src/main.ts
vite.config.ts                     # ngp + Cloudflare plugins, budgets, lint/fmt
public/                            # Served as-is (favicon, assets/)
src/
├── worker.ts                      # Worker entry: ASSETS lookup + render()
├── main.ts / main.server.ts       # Browser bootstrap and the render() contract
└── app/
    ├── routes.ts                  # Lazy-loaded route tree
    ├── app.config.ts              # Shared providers
    ├── app.config.server.ts       # SSR-only providers and overrides
    ├── rx-server-render-strategy.ts
    ├── auth/                      # TMDB token handling and interceptors
    ├── state/                     # rx-angular state per domain
    ├── data-access/               # TMDB API resources and image loader
    ├── pages/                     # Route-level components
    ├── ui/                        # Reusable components, patterns, design tokens
    └── shared/                    # CDK-style utilities
research/                          # Source list and per-source notes (reference only)
```

## Notes from making SSR work on Workers

The interesting parts of this repo are the places where "it works on Node"
stopped being true. Each is documented in the file it affects:

- **No `@angular/ssr`** — `vite-plugin-ngp` doesn't support `AngularAppEngine`,
  per-route render modes or the app shell. The SSR contract is a single
  `render(url, document)` function in
  [`src/main.server.ts`](src/main.server.ts), and the server around it is
  [`src/worker.ts`](src/worker.ts), written by hand. One consequence: router
  `redirectTo` routes used to come back as HTTP 302s and now render in place.
- **SVG icons without a filesystem or `window`** — `ngx-fast-svg`'s default load
  strategy reads `window` in its constructor and fetches icons over HTTP; the
  Node variant reads them from disk. Neither exists here, so icons are inlined
  into the server bundle at build time and resolved synchronously. See
  `ServerSvgLoadStrategy` in
  [`app.config.server.ts`](src/app/app.config.server.ts).
- **No hydration flicker** — rx-angular's concurrent strategies schedule change
  detection via `requestAnimationFrame`/`postMessage`, which never flush
  deterministically during SSR, so rendered views dropped back to their loading
  templates after hydration. Every strategy is remapped onto the synchronous
  `native` strategy on the server:
  [`rx-server-render-strategy.ts`](src/app/rx-server-render-strategy.ts).
- **Host allow-listing** — the SSR host guard is a deliberate SSRF defence; the
  deployed hostname has to be listed explicitly in
  [`src/main.server.ts`](src/main.server.ts).

## Research

[`research/sources.md`](research/sources.md) tracks the material surveyed while
building this — official docs, guides, and CLI history — each with a summary in
[`research/summaries/`](research/summaries/). It is reference material, not the
design of this repo: nothing there is the blueprint, and no code was copied from
it.

## Conventions

Coding standards for this repo — Angular v22+ idioms, signal-first state,
accessibility minimums — live in [`AGENTS.md`](AGENTS.md). In short:

- **Signals at the component boundary.** Inputs are `input()` / `model()`,
  outputs are `output()`, and anything derived is `computed()`. Components take
  plain values, not observables: a parent holding an observable converts it
  with `toSignal` before binding it.
- **rx-angular below it.** Domain state (`src/app/state/`), page adapters and
  the router state are `RxState`-based and stay that way; components read them
  through `toSignal`.
- **`@defer` for UI that loads on demand.** The account menu in the app shell is
  the example: it loads when the profile button is hovered, focused or
  clicked, from its own chunk, with no custom lazy-loading code.
- **Native `@for` tracking** — `track item.id`, never a `trackBy` helper.
- **No restated defaults** — no `standalone: true`, explicit `OnPush` or
  `ViewEncapsulation.Emulated`; `styleUrl` for a single stylesheet;
  self-closing tags for empty components.
