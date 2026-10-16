# syntax=docker/dockerfile:1

# ------------------------------------------------------------------------------
# Stage 1: Base Dependencies
# ------------------------------------------------------------------------------
FROM node:22-alpine AS base
WORKDIR /app

# Copy package manifests
COPY package.json ./
COPY bun.lock* package-lock.json* yarn.lock* pnpm-lock.yaml* ./

# Install dependencies
RUN npm install

# ------------------------------------------------------------------------------
# Stage 2: Development Container (with live reload)
# ------------------------------------------------------------------------------
FROM base AS dev
WORKDIR /app
COPY . .
ENV PORT=3000
ENV HOST=0.0.0.0
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ------------------------------------------------------------------------------
# Stage 3: Builder (Compile TypeScript & Production Bundle)
# ------------------------------------------------------------------------------
FROM base AS builder
WORKDIR /app
COPY . .
RUN npm run build

# ------------------------------------------------------------------------------
# Stage 4: Production Full-Stack Runner (Node + Express + Gemini Proxy)
# ------------------------------------------------------------------------------
FROM node:22-alpine AS production
WORKDIR /app

RUN apk add --no-cache python3

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

COPY package.json ./
COPY --from=base /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src ./src
COPY python/ ./python/
COPY schema.sql ./schema.sql
COPY firebase-applet-config.json ./firebase-applet-config.json
COPY server.ts ./

EXPOSE 3000

# Health check probe
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/healthz || exit 1

# Start full-stack server
CMD ["node", "--import", "tsx", "server.ts"]
