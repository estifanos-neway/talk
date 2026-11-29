# Talk admin dashboard image. Its own image, separate from the site's (it shares no code with it).
# Built by GitHub Actions (.github/workflows/image.yml), never on a server.
#   docker build -t talk-admin admin/
#   docker run -p 3300:3300 -e TALK_ADMIN_PASSWORD=... -e ADMIN_DATABASE_URL=postgres://... talk-admin

FROM node:22-trixie-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-trixie-slim AS runtime
ARG GIT_SHA=dev
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3300 \
    HOSTNAME=0.0.0.0 \
    GIT_SHA=$GIT_SHA
WORKDIR /app
# next build's standalone server: only the files the dashboard needs at run time.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3300
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3300)+'/login').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
