# Multi-stage Dockerfile for WorkSphere Node.js/Express Core API (Assessment 09)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S worksphere && adduser -S apiuser -G worksphere
COPY --from=builder --chown=apiuser:worksphere /app/dist ./dist
COPY --from=builder --chown=apiuser:worksphere /app/src/db/migrations ./dist/db/migrations
COPY --from=builder --chown=apiuser:worksphere /app/package.json ./package.json
COPY --from=builder --chown=apiuser:worksphere /app/node_modules ./node_modules
RUN mkdir -p /app/uploads && chown -R apiuser:worksphere /app/uploads
USER apiuser
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:4000/health >/dev/null 2>&1 || exit 1
CMD ["node", "dist/server.js"]
