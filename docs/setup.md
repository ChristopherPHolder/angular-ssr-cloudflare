# Setup

Everything needed to run this repo locally, deploy it to a Cloudflare account,
and keep it building. The [README](../README.md) has the short version; this is
the long one.

- [Local development](#local-development)
- [Deploying to your own Cloudflare account](#deploying-to-your-own-cloudflare-account)
- [Continuous deployment](#continuous-deployment)
- [Editor and agent tooling](#editor-and-agent-tooling)
- [Dependencies and upgrades](#dependencies-and-upgrades)
- [Troubleshooting](#troubleshooting)

## Local development

### Prerequisites

| Tool    | Version                   | Where it's pinned                           |
| ------- | ------------------------- | ------------------------------------------- |
| Node.js | 26                        | [`.node-version`](../.node-version)         |
| npm     | 12                        | `packageManager` in `package.json`          |
| Vite+   | 1.9 (optional global CLI) | `vite-plus` in `package.json`               |
| TMDB    | An API read access token  | [`.dev.vars.example`](../.dev.vars.example) |

The [Vite+ global CLI](https://viteplus.dev/guide/) (`vp`) is optional. The
local `vite-plus` package provides it to the npm scripts, and with the global
CLI installed `vp` picks up the pinned Node.js and npm by itself.

npm 12 blocks dependency install scripts unless `allowScripts` in
`package.json` approves them. Only `esbuild` and `workerd` are approved; both
only verify the platform binary they already get from an optional dependency.
If you add a dependency whose install script has to run, approve it there.

### Install

```bash
npm install
```

The `prepare` script runs `vp config`, which points `core.hooksPath` at
[`.vite-hooks/`](../.vite-hooks/). From then on every commit runs `vp staged`,
which runs `vp check --fix` (format, lint, type check) on the staged files. Use
`vp hooks status` to see whether the hook is active in your clone, and
`vp hooks disable` to turn it off there.

### TMDB token

The app reads [The Movie Database](https://www.themoviedb.org/) API with an
_API Read Access Token_ (the long v4 bearer token, not the short v3 API key).
Get one from [TMDB → Settings → API](https://www.themoviedb.org/settings/api),
then put it in `.dev.vars`, which Wrangler loads into the local Worker and git
ignores:

```bash
cp .dev.vars.example .dev.vars
# then set TMDB_READ_ACCESS_TOKEN=<your token>
```

The token is a Worker secret and never reaches the browser. See
[Architecture → TMDB access](architecture.md#tmdb-access) for how browser
requests, server rendering and signed-in users each get to TMDB.

### Run it

```bash
npm run dev
```

The dev server runs on <http://localhost:4200/>. Template, stylesheet and
inline-style edits update in place; other edits reload the page.

There is no Node server behind it. The Cloudflare Vite plugin runs the Worker in
Miniflare, Cloudflare's local simulator, on `workerd`, the runtime production
uses, with every binding from `wrangler.jsonc` available locally:

- A Node-only or browser-only API fails on the first request here, not after a
  deploy.
- `PAGE_CACHE` is a local KV store in `.wrangler/state/`. Delete that folder to
  start from an empty cache.
- `request.cf` is a real `cf` object for your connection, so lists are
  localised to your country as they would be in production.
- Worker logs print in the terminal, and <http://localhost:4200/__debug> opens
  Chrome DevTools attached to the Worker.

The page cache is skipped in development, so every reload renders fresh.
[Architecture → Cloudflare locally](architecture.md#cloudflare-locally-the-worker-on-miniflare)
covers what Miniflare simulates and what it doesn't.

To exercise the built output the way it will be deployed:

```bash
npm run build
npm run preview
```

`build` writes `dist/client` (static assets) and `dist/ssr` (the Worker plus the
generated `wrangler.json`), and `preview` serves them through Miniflare with the
page cache on, so `x-cache` shows `MISS`, then `HIT`, as it would in production:

```bash
curl -sI <the URL preview prints> | grep x-cache
```

### Validating changes

There is no unit test suite. Before opening a PR, run:

```bash
npm run check   # Oxfmt, Oxlint (type-aware) and a TypeScript check, warnings fail
npm run build   # also type-checks Angular templates, and fails on any error
```

`check` doesn't see Angular templates; the build does. CI runs both on every
push to `main`.

## Deploying to your own Cloudflare account

The repo deploys to `angular-ssr-cloudflare.chris-holder.workers.dev`. To run
your own copy you need a Cloudflare account (the free plan is enough), and a
handful of names changed to match it.

### 1. Sign in to Wrangler

```bash
npx wrangler login
npx wrangler whoami   # note the account id
```

Your `workers.dev` subdomain is under **Workers & Pages → Settings** in the
Cloudflare dashboard. The steps below call it `<subdomain>`.

### 2. Point the hostnames at your subdomain

Angular's SSR host guard rejects any request whose `Host` header isn't
allow-listed, and the workflows smoke-test fixed URLs. Replace `chris-holder`
with your subdomain in:

| File                                                                | What uses it                                         |
| ------------------------------------------------------------------- | ---------------------------------------------------- |
| [`src/main.server.ts`](../src/main.server.ts)                       | `allowedHosts`: production and `*.<subdomain>` entry |
| [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)   | Environment URL and the smoke test                   |
| [`.github/workflows/preview.yml`](../.github/workflows/preview.yml) | Comment on the Preview hostname                      |
| [`README.md`](../README.md)                                         | Live link and Preview URLs                           |

[`index.html`](../index.html) also loads Cloudflare Web Analytics with this
site's beacon token. Replace the token with one from **Analytics & Logs → Web
Analytics** in your account, or delete the script.

```bash
git grep -n chris-holder
```

lists every occurrence. If you also rename the Worker (`name` in
[`wrangler.jsonc`](../wrangler.jsonc)), change the hostnames to match, and the
`WORKER` variable in
[`preview-cleanup.yml`](../.github/workflows/preview-cleanup.yml).

A custom domain works the same way: add it to `allowedHosts`, or every request
on it fails with `NG05706`.

### 3. Create the Previews KV namespace

Production's `PAGE_CACHE` namespace has no `id` in `wrangler.jsonc`: the first
`wrangler deploy` creates it. Previews don't get that, so their namespace is
created by hand and its id written into the `previews` block:

```bash
npx wrangler kv namespace create PAGE_CACHE_PREVIEWS
```

Copy the `id` it prints over the one in `previews.kv_namespaces` in
[`wrangler.jsonc`](../wrangler.jsonc). The id in the repo belongs to the
original account and won't resolve in yours. If you never deploy Previews you
can skip this step.

### 4. Store the TMDB token

Production and Previews keep separate secrets, and Previews don't inherit
production's:

```bash
npx wrangler secret put TMDB_READ_ACCESS_TOKEN
npx wrangler preview base-config secret put TMDB_READ_ACCESS_TOKEN
```

`secrets.required` in `wrangler.jsonc` makes Wrangler refuse to deploy either
one while its secret is missing.

On a fresh account the Worker doesn't exist yet. `wrangler secret put` then
offers to create it; accept, because a first deploy without the secret is
refused.

### 5. Deploy

```bash
npm run deploy
```

This builds, then runs `wrangler deploy` against the generated
`dist/ssr/wrangler.json`, which points `assets.directory` at `dist/client`.
Don't pass `-c wrangler.jsonc`: the source config has no assets directory.

Open `https://angular-ssr-cloudflare.<subdomain>.workers.dev`. A page that
renders with movie posters means the secret, the host guard and the asset
binding are all working.

## Continuous deployment

Three workflows in [`.github/workflows/`](../.github/workflows/) deploy and
clean up. They need two repository secrets:

```bash
gh secret set CLOUDFLARE_API_TOKEN
gh secret set CLOUDFLARE_ACCOUNT_ID
```

Create the token in the Cloudflare dashboard under **My Profile → API Tokens**
from the **Edit Cloudflare Workers** template, scoped to the account that owns
the Worker. A token from another account fails with
`Authentication error [code: 10000]`. The template includes Workers KV Storage:
Edit, which the first deploy needs to create `PAGE_CACHE`.

| Workflow                                                          | Runs                                 | Does                                                                        |
| ----------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------- |
| [`deploy.yml`](../.github/workflows/deploy.yml)                   | On push to `main`; by hand on `main` | `check`, `build`, `wrangler deploy`, then curls the production URL          |
| [`preview.yml`](../.github/workflows/preview.yml)                 | By hand on any branch                | `build`, `wrangler preview`, then curls the Preview; URL in the run summary |
| [`preview-cleanup.yml`](../.github/workflows/preview-cleanup.yml) | Hourly; by hand with a custom TTL    | Deletes Previews last deployed more than 24 hours ago                       |

Running `deploy.yml` by hand is for re-deploying `main`, for example after
rotating a secret; the job refuses any other branch. Production deploys queue
rather than cancel each other, so an in-flight deploy always finishes.

To get a Preview of a branch:

```bash
gh workflow run preview.yml --ref <branch>
```

or **Actions → Preview → Run workflow**. The Preview is named after the branch,
lowercased, with anything outside `a-z0-9` turned into `-` and cut to 32
characters (`feat/Contact_Sheet` becomes `feat-contact-sheet`), and served from
`https://<name>-angular-ssr-cloudflare.<subdomain>.workers.dev`. Running it
again on the same branch updates that Preview and restarts its 24 hours.

These are Cloudflare [Previews](https://developers.cloudflare.com/workers/previews/),
not Version URLs, which run against production's resources. Previews inherit no
bindings, so the `previews` block in `wrangler.jsonc` repeats the ones the
Worker reads, with `PAGE_CACHE` on the namespace from
[step 3](#3-create-the-previews-kv-namespace). Every Preview shares that
namespace, which is safe because cache keys are scoped to the deployed version.

## Editor and agent tooling

### VS Code

The repo ships a [`.vscode/`](../.vscode/) folder:

- **Extensions** — the Angular Language Service and the Vite+ extension pack
  are recommended on first open.
- **Format on save** — Oxfmt formats, and Oxlint fixes apply on save, so the
  editor matches `vp check --fix`.
- **Debugging** — the `vite dev` launch configuration starts `npm run dev` and
  opens Chrome against it.

`strictTemplates` and `typeCheckHostBindings` sit in `angularCompilerOptions` in
[`tsconfig.json`](../tsconfig.json) so the language service reports the same
template errors the build does.

### Coding agents

| File                                                                               | For                                                                                                        |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [`AGENTS.md`](../AGENTS.md), [`CLAUDE.md`](../CLAUDE.md)                           | Coding standards. The two files are kept identical; edit both                                              |
| [`.mcp.json`](../.mcp.json), [`.codex/config.toml`](../.codex/config.toml)         | The Angular CLI MCP server (`ng mcp`) for Claude Code and Codex                                            |
| [`.claude/settings.json`](../.claude/settings.json)                                | Enables Google Chrome's `modern-web-guidance` plugin in Claude Code                                        |
| [`.claude/skills/`](../.claude/skills/), [`skills-lock.json`](../skills-lock.json) | The `angular-developer` skill from [`angular/skills`](https://github.com/angular/skills), pinned by commit |

The block between `<!--VITE PLUS START-->` and `<!--VITE PLUS END-->` in
`AGENTS.md` and `CLAUDE.md` is maintained by `vp config`; edit outside it. The
skills are copied in verbatim by `npx skills` and excluded from formatting,
because reformatting them would break the hashes in `skills-lock.json`.

## Dependencies and upgrades

### Angular and TypeScript are pinned to a minor

`@push-based/vite-plugin-ngp` compiles Angular with **ngp**, Angular's
Rust-and-TypeScript preprocessor, and the plugin carries its own build of it
made from a specific Angular commit. ngp uses internals of `@angular/compiler`
that change between minors, so the plugin accepts Angular
`>=22.3.0-rc.0 <22.4.0` and every `@angular/*` package is held to `~22.3.x`.
Moving to the next Angular minor waits on a plugin release that supports it.

TypeScript is held to `~6.0` for the same reason: Angular 22.3's compiler only
accepts `>=6.0 <6.1`.

`vite` is overridden to Vite+'s core build (`@voidzero-dev/vite-plus-core`) so
every plugin resolves the same Vite.

### Bindings and generated types

[`worker-configuration.d.ts`](../worker-configuration.d.ts) is generated from
`wrangler.jsonc` and declares the `Env` the Worker sees. After adding or
renaming a binding, secret or variable, regenerate it:

```bash
npm run cf-typegen
```

It is excluded from formatting and linting.

### Deprecations fail the build

`typescript/no-deprecated` is a lint error, so an upgrade that deprecates an
API in use fails `npm run check` until the call is replaced.

### Known `npm audit` findings

`npm audit` reports `minimatch` ReDoS advisories. They come from `ng-morph`,
which `@rx-angular/cdk` and `@rx-angular/state` depend on for their schematics.
It only runs at build time and never reaches the browser or Worker bundles; the
fix needs an `ng-morph` release from upstream.

## Troubleshooting

| Symptom                                                    | Cause and fix                                                                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Every page fails with `NG05706`, or a 400                  | The hostname isn't in `allowedHosts` in `src/main.server.ts`. Add it. This also happens if the account's `workers.dev` subdomain is renamed.                                         |
| The app works, but view-source shows an empty `<app-root>` | Pages aren't server-rendered: `assets.html_handling` isn't `"none"`, so the asset server answers navigations with the raw `index.html` and the Worker never runs.                    |
| TMDB requests fail with 401                                | `TMDB_READ_ACCESS_TOKEN` is missing or wrong: check `.dev.vars` locally, or `wrangler secret list` when deployed. It must be the API Read Access Token; the v3 API key doesn't work. |
| Wrangler refuses to deploy over a missing secret           | Set it for that target: `wrangler secret put` for production, `wrangler preview base-config secret put` for Previews.                                                                |
| CI fails with `Authentication error [code: 10000]`         | `CLOUDFLARE_API_TOKEN` comes from a different Cloudflare account than the one that owns the Worker, or lacks the Workers template permissions.                                       |
| The Preview workflow fails on the KV namespace             | `previews.kv_namespaces[0].id` in `wrangler.jsonc` doesn't exist in your account. Create one ([step 3](#3-create-the-previews-kv-namespace)).                                        |
| KV writes hit the free plan's daily limit                  | Something is rendering far more pages than visitors ask for, such as a cron warming the cache. `triggers.crons` is empty on purpose; see the comment in `wrangler.jsonc`.            |
| `vp check` passes but the build fails on a template        | Expected: `vp check` doesn't type-check Angular templates. Fix the error the build reports.                                                                                          |
| Install fails on a blocked install script                  | npm 12 runs only the scripts approved in `allowScripts`. Approve the package there if its script has to run.                                                                         |
| Tooling behaves oddly (wrong Node, npm or Vite)            | Run `vp env doctor` and include its output when asking for help.                                                                                                                     |
