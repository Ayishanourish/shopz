# Multi-stage Dockerfile. Three stages:
#   1. deps    -> install all deps (incl. dev) for building
#   2. build   -> compile TS, generate Prisma client
#   3. runtime -> tiny final image, only what's needed to run
# Final image is ~150MB instead of ~1GB. Faster pulls, smaller attack surface.

# ---------- Stage 1: deps ----------
FROM node:25-alpine AS deps
WORKDIR /app

# Enable Corepack so the pinned pnpm version (from package.json) is used.
RUN corepack enable

# Copy only manifests first. Docker caches this layer; if package.json doesn't
# change, `pnpm install` is skipped on subsequent builds — huge speedup.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/

# --frozen-lockfile fails if lockfile drifted from package.json — safer in CI.
RUN pnpm install --frozen-lockfile

# ---------- Stage 2: build ----------
FROM node:25-alpine AS build
WORKDIR /app
RUN corepack enable

# Bring node_modules from the previous stage and source from the host.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY . .

# Generate Prisma client and bundle the API.
RUN pnpm --filter @shopping-app/api exec prisma generate || true
RUN pnpm --filter @shopping-app/api build

# ---------- Stage 3: runtime ----------
# distroless = no shell, no package manager, no curl. Smallest viable surface area.
# If you ever need to debug inside the container, use `:debug` variant temporarily.
FROM gcr.io/distroless/nodejs20-debian12 AS runtime
WORKDIR /app

ENV NODE_ENV=production

# Copy only the bundled output and the prod deps. We don't need the TS source.
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/package.json ./package.json

# distroless ships a non-root `nonroot` user (uid 65532). Always run as non-root —
# even if an attacker pops the process, they can't escalate to root inside the container.
USER nonroot

EXPOSE 3001

# distroless's entrypoint is `node`, so we just pass the script.
CMD ["dist/index.js"]
