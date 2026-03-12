# ── Base ──────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS base
WORKDIR /app
RUN apk add --no-cache dumb-init
COPY package*.json ./

# ── Development ───────────────────────────────────────────────────────────────
FROM base AS development
RUN npm install
COPY . .
EXPOSE 4000
CMD ["dumb-init", "node", "--watch", "src/index.js"]

# ── Production ────────────────────────────────────────────────────────────────
FROM base AS production
RUN npm ci --only=production
COPY . .
EXPOSE 4000
CMD ["dumb-init", "node", "src/index.js"]
