# ─── Manga Wave Dedicated Playwright Extractor Worker ───────────────────────
FROM node:22-bookworm-slim AS base

ENV PORT=3001 \
    PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium \
    SCANTRAD_USER_DATA_DIR=/data/playwright/scantrad \
    SCANTRAD_HEADLESS=true

# System Chromium + minimal runtime fonts/libs for Playwright
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      chromium \
      ca-certificates \
      curl \
      fonts-liberation \
      fonts-noto-core \
      libasound2 \
      libatk-bridge2.0-0 \
      libatk1.0-0 \
      libcups2 \
      libdbus-1-3 \
      libdrm2 \
      libgbm1 \
      libgtk-3-0 \
      libnspr4 \
      libnss3 \
      libx11-xcb1 \
      libxcomposite1 \
      libxdamage1 \
      libxfixes3 \
      libxkbcommon0 \
      libxrandr2 \
      xdg-utils \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm ci --include=dev

COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts

RUN npm run build \
    && npm prune --omit=dev \
    && mkdir -p /data/playwright/scantrad \
    && chown -R node:node /app /data/playwright

ENV NODE_ENV=production

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3001/health >/dev/null || exit 1

CMD ["node", "dist/index.js"]
