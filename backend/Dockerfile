# syntax=docker/dockerfile:1

# Libraries. Rebuilt only when pom.xml changes.
FROM maven:3.9-eclipse-temurin-21-alpine AS deps
WORKDIR /workspace
COPY pom.xml ./
RUN mvn dependency:go-offline -B

# Development: the sources are mounted, compiled on change and restarted by Spring DevTools.
FROM deps AS dev
COPY docker/dev-run.sh /usr/local/bin/dev-run.sh
ARG APP_VERSION=1.0.0
ARG APP_GIT_COMMIT=unknown
ARG APP_GIT_BRANCH=unknown
ARG APP_BUILD_TIME=unknown
ENV APP_VERSION=${APP_VERSION} APP_GIT_COMMIT=${APP_GIT_COMMIT} APP_BUILD_TIME=${APP_BUILD_TIME}
LABEL org.opencontainers.image.title="stockledger-backend-dev" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_GIT_COMMIT}" \
      org.opencontainers.image.ref.name="${APP_GIT_BRANCH}" \
      org.opencontainers.image.created="${APP_BUILD_TIME}"
EXPOSE 8080
CMD ["sh", "/usr/local/bin/dev-run.sh"]

FROM deps AS build
COPY src src
RUN mvn clean package -DskipTests -B

# Last stage, so a plain "docker build" and Railway use it.
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache wget \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

COPY --from=build --chown=appuser:appgroup /workspace/target/*.jar app.jar

# Kept near the end, so a new commit does not rebuild the layers above.
ARG APP_VERSION=1.0.0
ARG APP_GIT_COMMIT=unknown
ARG APP_GIT_BRANCH=unknown
ARG APP_BUILD_TIME=unknown
ENV APP_VERSION=${APP_VERSION} APP_GIT_COMMIT=${APP_GIT_COMMIT} APP_BUILD_TIME=${APP_BUILD_TIME}
LABEL org.opencontainers.image.title="stockledger-backend" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_GIT_COMMIT}" \
      org.opencontainers.image.ref.name="${APP_GIT_BRANCH}" \
      org.opencontainers.image.created="${APP_BUILD_TIME}"

USER appuser
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD sh -c 'wget -qO- "http://localhost:${PORT:-8080}/actuator/health" | grep -q "\"status\":\"UP\"" || exit 1'

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "/app/app.jar"]
