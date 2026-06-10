import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Vite is the dev server + build tool. In dev it serves modules over native
// ESM (instant HMR); in prod it builds with Rollup (tree-shaking, code splitting).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // During local dev, /api/* requests are proxied to the Fastify server.
    // This avoids CORS in dev and matches the production setup where ALB routes
    // /api to the api service and / to the web service.
    proxy: {
      // Web calls /api/auth/login; the API serves /auth/login (no prefix).
      // The rewrite strips the leading /api before forwarding. In production
      // ALB / CloudFront does the same path-strip via a listener rule, so the
      // API code stays prefix-agnostic in both environments.
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  build: {
    // Source maps in prod let Sentry de-minify stack traces. Upload them to Sentry,
    // then exclude from the final upload to S3 (don't serve them publicly).
    sourcemap: true,
    // Split vendor chunks so users don't re-download react/router on every release.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          query: ['@tanstack/react-query'],
        },
      },
    },
  },
});
