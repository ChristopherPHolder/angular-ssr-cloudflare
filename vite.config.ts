import { cloudflare } from '@cloudflare/vite-plugin';
import { ngp } from '@push-based/vite-plugin-ngp';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    ngp({
      // `ssr` stays off on purpose. It would make ngp own the `ssr`
      // environment — its own outDir, its own build input, and a Node-based
      // render middleware — but the server here is a Cloudflare Worker that
      // has to run in workerd. The Cloudflare plugin owns that environment
      // instead, and ngp still compiles it correctly: it keys off the
      // environment's *consumer*, so the Worker gets the server compiler, with
      // no HMR code and `ngServerMode: true`.
      entries: ['src/main.ts', 'src/worker.ts'],
      budgets: [
        { type: 'initial', maximumWarning: '500kB', maximumError: '1MB' },
        { type: 'anyComponentStyle', maximumWarning: '4kB', maximumError: '8kB' },
      ],
    }),
    // `viteEnvironment.name: 'ssr'` is the full-stack wiring: the Worker
    // becomes the SSR environment rather than a standalone one beside the app.
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
  ],
});
