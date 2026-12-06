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

Angular and TypeScript are pinned to a minor (`~22.3`, `~6.0`) because the ngp
compiler depends on Angular internals; see
[Setup → Dependencies and upgrades](docs/setup.md#dependencies-and-upgrades).

## Documentation

| Document                             | Covers                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| [Setup](docs/setup.md)               | Local development, deploying to your own Cloudflare account, CI, tooling, troubleshooting |
| [Architecture](docs/architecture.md) | Request flow, the KV page cache, rendering, TMDB access and the build                     |
| [`AGENTS.md`](AGENTS.md)             | Coding standards, for people and coding agents                                            |
| [Research](research/sources.md)      | Sources surveyed before building this, with summaries                                     |

## Getting started

Requires Node.js 26 and npm 12, and a TMDB
[API Read Access Token](https://www.themoviedb.org/settings/api).

```bash
npm install
cp .dev.vars.example .dev.vars   # then set TMDB_READ_ACCESS_TOKEN
npm run dev
```

The dev server runs on <http://localhost:4200/>. There is no Node server in
development either: the Cloudflare Vite plugin runs the Worker in Miniflare, on
the same `workerd` runtime production uses, with its KV namespace, assets,
secrets and `request.cf` all simulated locally. SSR in development behaves the
way it does in production; see
[Architecture → Cloudflare locally](docs/architecture.md#cloudflare-locally-the-worker-on-miniflare).
Template, stylesheet and inline-style edits update in place; other edits reload
the page.

The token is a Worker secret and never reaches the browser: the browser calls
TMDB through the Worker at `/api/tmdb`, and server-side rendering calls TMDB
directly. Signing in to the app uses each user's own TMDB account, so the app's
token only needs read access.

[Setup](docs/setup.md) covers the rest: the pre-commit hook, the Vite+ CLI,
editor and agent tooling, and deploying to your own account.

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

| Trigger                        | Workflow                                                       | Result                                               |
| ------------------------------ | -------------------------------------------------------------- | ---------------------------------------------------- |
| Push to `main`, or run by hand | [`deploy.yml`](.github/workflows/deploy.yml)                   | Check, build, `wrangler deploy` to production        |
| Run by hand on a branch        | [`preview.yml`](.github/workflows/preview.yml)                 | `wrangler preview`, URL in the run summary           |
| Hourly                         | [`preview-cleanup.yml`](.github/workflows/preview-cleanup.yml) | Previews last deployed over 24 hours ago are deleted |

To get a Preview, open **Actions → Preview → Run workflow** and pick the
branch, or:

```bash
gh workflow run preview.yml --ref <branch>
```

The Preview is named after the branch (`feat/Contact_Sheet` becomes
`feat-contact-sheet`) and served from
`https://<name>-angular-ssr-cloudflare.chris-holder.workers.dev`. Both workflows
curl the deployed URL afterwards, so an SSR failure behind a green build still
fails the run.

Deploying by hand is `npx wrangler login`, then `npm run deploy`.

Two settings in [`wrangler.jsonc`](wrangler.jsonc) make SSR work at all:

- **`assets.binding: "ASSETS"`** — lets Cloudflare serve static files before the
  Worker is invoked, and lets the Worker read `/index.html` as the template it
  renders into.
- **`assets.html_handling: "none"`** — without it the asset server answers `/`
  with the unrendered `index.html` and the Worker never runs. With it, only exact
  file paths match an asset, so every navigation falls through to SSR.

> **Deploying under your own account or hostname?** Hostnames, the Previews KV
> namespace, secrets and the CI token all need changing.
> [Setup → Deploying to your own Cloudflare account](docs/setup.md#deploying-to-your-own-cloudflare-account)
> walks through each one. Miss the hostname in `allowedHosts` and every request
> fails with `NG05706`.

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
wrangler.jsonc                     # Worker config: assets, KV, secrets, Previews
public/                            # Served as-is (favicon, assets/)
src/
├── worker.ts                      # Worker entry: TMDB proxy, page cache, render()
├── main.ts / main.server.ts       # Browser bootstrap and the render() contract
└── app/
    ├── routes.ts                  # Lazy-loaded route tree
    ├── app.config.ts              # Shared providers
    ├── app.config.server.ts       # SSR-only providers and overrides
    ├── rx-server-render-strategy.ts
    ├── renderer/                  # SVG icons inlined for the server bundle
    ├── auth/                      # TMDB sign-in and the user-token interceptor
    ├── state/                     # rx-angular state per domain
    ├── data-access/               # TMDB API resources and image loader
    ├── pages/                     # Route-level components
    ├── ui/                        # Reusable components, patterns, design tokens
    └── shared/                    # CDK-style utilities
docs/                              # Setup and architecture
research/                          # Source list and per-source notes (reference only)
.github/workflows/                 # Deploy, Preview and Preview cleanup
```

## Notes from making SSR work on Workers

The interesting parts of this repo are the places where "it works on Node"
stopped being true. Each is documented in the file it affects, and
[Architecture](docs/architecture.md) puts them together:

- **No `@angular/ssr`** — `vite-plugin-ngp` doesn't support `AngularAppEngine`,
  per-route render modes or the app shell. The SSR contract is a single
  `render()` function in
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
- **Caching rendered pages in KV** — a render costs TMDB round trips, so pages
  are cached per country in Workers KV and served stale-while-revalidate. Keys
  are scoped to the deployed version, because a cached page names bundles the
  next deploy deletes. See [`src/worker.ts`](src/worker.ts) and
  [The page cache](docs/architecture.md#the-page-cache).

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
