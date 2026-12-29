# ---- dev: used by docker-compose for local development (source is bind-mounted over this) ----
FROM node:22-alpine AS dev

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 4200

CMD ["npm", "start", "--", "--host", "0.0.0.0", "--port", "4200"]

# ---- build: compiles the Angular app to a static bundle ----
FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# App version baked into the bundle at build time (see scripts/set-version.mjs, run
# automatically via the `prebuild` npm lifecycle script). Set from the release tag by
# .github/workflows/docker-release.yml and docker-prerelease.yml; defaults to the committed placeholder otherwise.
ARG APP_VERSION=0.0.0
ENV APP_VERSION=$APP_VERSION

RUN npm run build

# ---- production: Nginx (non-root) serving the static build ----
FROM nginxinc/nginx-unprivileged:alpine AS production

# Time zones for the TZ variable set by docker compose (nginx logs). The image runs as the
# unprivileged nginx user (uid 101).
USER root
RUN apk add --no-cache tzdata
# The welcome page of the base image: the build has no index.html to overwrite it, so it would be
# served at /index.html, and being root-owned it would fail the startup script.
RUN rm -rf /usr/share/nginx/html/*
USER 101

COPY --from=build --chown=nginx:nginx /app/dist/PaletTop/browser /usr/share/nginx/html
COPY --chown=nginx:nginx nginx.conf /etc/nginx/conf.d/default.conf
COPY --chown=nginx:nginx security-headers.conf /etc/nginx/snippets/security-headers.conf

# Backend URL is resolved at container startup, not baked into the build — see
# docker-entrypoint.d/20-envsubst-runtime-config.sh and src/assets/env.js.
# Override with: docker run -e API_BASE_URL=https://api.example.com ...
COPY --chown=nginx:nginx docker-entrypoint.d/20-envsubst-runtime-config.sh /docker-entrypoint.d/20-envsubst-runtime-config.sh
RUN chmod +x /docker-entrypoint.d/20-envsubst-runtime-config.sh

EXPOSE 8080
