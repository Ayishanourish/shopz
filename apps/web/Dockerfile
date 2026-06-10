# Two-stage build: build the static SPA, then serve it with nginx.
# nginx is overkill for static files but it's battle-tested, supports HTTP/2,
# does gzip/brotli, and lets us set cache-control headers per path.
# In AWS, this image runs behind CloudFront, so nginx is just origin.

# ---------- Stage 1: build ----------
FROM node:20-alpine AS build
WORKDIR /app
RUN corepack enable

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
RUN pnpm install --frozen-lockfile

COPY . .
# `vite build` reads VITE_* env vars at BUILD time and bakes them into the bundle.
# Don't bake secrets here — only public, per-environment values like API URL.
RUN pnpm --filter @shopping-app/web build

# ---------- Stage 2: runtime ----------
FROM nginx:1.27-alpine AS runtime

# Replace default nginx config with our SPA-aware one (see file below).
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

# Copy the built static assets into nginx's web root.
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

# nginx alpine already runs the master as root and drops to nginx user for workers.
# Listen on a non-privileged port (8080) so we don't need root for binding.
EXPOSE 8080

# stop-signal SIGQUIT lets nginx finish in-flight requests before exiting.
STOPSIGNAL SIGQUIT

CMD ["nginx", "-g", "daemon off;"]
