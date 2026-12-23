# syntax=docker/dockerfile:1

# Packages. Rebuilt only when package.json or package-lock.json changes.
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Development: the project folder is mounted and Vite updates the browser on change.
FROM deps AS dev
COPY docker/dev-run.sh /usr/local/bin/dev-run.sh
RUN cp package-lock.json node_modules/.stockledger-lock
ARG APP_VERSION=1.0.0
ARG APP_GIT_COMMIT=unknown
ARG APP_GIT_BRANCH=unknown
ARG APP_BUILD_TIME=unknown
LABEL org.opencontainers.image.title="stockledger-frontend-dev" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_GIT_COMMIT}" \
      org.opencontainers.image.ref.name="${APP_GIT_BRANCH}" \
      org.opencontainers.image.created="${APP_BUILD_TIME}"
EXPOSE 5173
CMD ["sh", "/usr/local/bin/dev-run.sh"]

FROM deps AS build
COPY . .
ARG VITE_API_BASE_URL=""
ARG VITE_BUSINESS_TIME_ZONE="Asia/Kolkata"
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} VITE_BUSINESS_TIME_ZONE=${VITE_BUSINESS_TIME_ZONE}
RUN npm run build

# Last stage, so a plain "docker build" uses it.
FROM nginx:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# Kept near the end, so a new commit does not rebuild the layers above.
ARG APP_VERSION=1.0.0
ARG APP_GIT_COMMIT=unknown
ARG APP_GIT_BRANCH=unknown
ARG APP_BUILD_TIME=unknown
RUN printf '{"name":"stockledger-frontend","version":"%s","commit":"%s","buildTime":"%s"}\n' \
      "$APP_VERSION" "$APP_GIT_COMMIT" "$APP_BUILD_TIME" > /usr/share/nginx/html/version.json
LABEL org.opencontainers.image.title="stockledger-frontend" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_GIT_COMMIT}" \
      org.opencontainers.image.ref.name="${APP_GIT_BRANCH}" \
      org.opencontainers.image.created="${APP_BUILD_TIME}"

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/nginx-health || exit 1
