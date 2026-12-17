# ---- Stage 1: Build workspace ----
FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Native build deps for better-sqlite3 + upgrade npm past 10.9.9 exit-handler bug
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/* \
    && npm install -g npm@11 --no-audit --no-fund

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY scripts/catalog/package.json scripts/catalog/

RUN npm install --registry=https://registry.npmjs.org --no-audit --no-fund --fetch-retries=5 --maxsockets=8

COPY packages/shared packages/shared
COPY apps/server apps/server
COPY apps/web apps/web
COPY scripts/catalog scripts/catalog

RUN npm run build

# ---- Stage 2: Minimal production runtime ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NODE_OPTIONS=--max-old-space-size=384
ENV PORT=3000
ENV HOST=0.0.0.0
ENV DB_PATH=/app/data/regele.db

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/server/package.json ./apps/server/
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/web/dist ./apps/web/dist
COPY --from=builder /app/scripts/catalog ./scripts/catalog

# Include pre-curated SQLite catalog so fresh deployments auto-seed automatically
COPY data/ ./seed-data/

RUN mkdir -p /app/data /data

EXPOSE 3000

# Auto-seed SQLite DB from prebuilt seed-data on boot (works on Render ephemeral disk & Fly.io volumes)
CMD ["sh", "-c", "mkdir -p \"$(dirname \"$DB_PATH\")\" && if [ ! -f \"$DB_PATH\" ]; then if [ -f /app/seed-data/regele.db ]; then cp /app/seed-data/regele.db \"$DB_PATH\"; elif [ -f /app/seed-data/catalog-snapshot.json ]; then npx tsx scripts/catalog/src/export-import.ts import /app/seed-data/catalog-snapshot.json; fi; fi && node apps/server/dist/index.js"]
