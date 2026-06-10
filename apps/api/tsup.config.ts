import { defineConfig } from 'tsup';

// tsup wraps esbuild. We use it to produce a single bundled JS file for prod.
// Why bundle?
//   1. Smaller Docker image — no need to ship node_modules with hundreds of files.
//   2. Faster cold start — one require() vs hundreds.
//   3. Tree-shakes unused code from libs.
// Native deps that can't be bundled (e.g. prisma client) are listed in 'external'.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  sourcemap: true, // Pino + Sentry use sourcemaps to give readable stack traces.
  clean: true,
  splitting: false,
  minify: false, // Server code gains nothing from minification; debug-friendly stacks > a few KB.
  external: ['@prisma/client', '.prisma/client'],
});
