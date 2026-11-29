# Talk web app and worker image. Built by GitHub Actions (.github/workflows/image.yml), never on a server.
#   docker build -t talk .
#   docker run --init -p 3000:3000 --env-file .env -v talk-data:/data talk

FROM node:22-trixie-slim AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build \
 && rm -rf .next/cache \
 && npm prune --omit=dev --no-audit --no-fund

FROM node:22-trixie-slim AS runtime
ARG GIT_SHA=dev
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TALK_DATA_DIR=/data \
    GIT_SHA=$GIT_SHA
WORKDIR /app
# ffmpeg cuts the short voice clips learners hear back ("Listen to this bit", issues) and decodes uploads that aren't WAV.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/* \
 && ffmpeg -hide_banner -version > /dev/null
RUN mkdir -p /data && chown node:node /data
COPY --from=build --chown=node:node /app /app
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/login').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# compose runs this with `init: true`; with plain `docker run`, add --init so signals reach the server.
CMD ["node_modules/.bin/next", "start"]
