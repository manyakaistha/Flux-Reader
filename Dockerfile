# syntax=docker/dockerfile:1
# Flux Reader web + account server: one image, data in /data (mount a volume there).

# ---- 1. build the web app -------------------------------------------------------------------
FROM node:24-slim AS web-build
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# ---- 2. build the server (tsc) + production-only deps ----------------------------------------
FROM node:24-slim AS server-build
WORKDIR /build/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/tsconfig.json ./
COPY server/src ./src
RUN npm run build && npm ci --omit=dev --ignore-scripts

# ---- 3. runtime -------------------------------------------------------------------------------
FROM node:24-slim
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=8080 \
    WEB_DIR=/app/web
WORKDIR /app/server
COPY --from=server-build /build/server/node_modules ./node_modules
COPY --from=server-build /build/server/dist ./dist
COPY server/package.json ./
COPY --from=web-build /build/web/dist /app/web
COPY server/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod 0755 /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# The entrypoint starts as root only to fix ownership of a freshly mounted /data (e.g. Render disks are
# root-owned), then drops to the unprivileged `node` user before exec'ing the server.
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/index.js"]
