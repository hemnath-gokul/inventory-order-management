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
RUN mvn clean package -DskipTests -B \
    && cp target/*.jar app.jar \
    && java -Djarmode=tools -jar app.jar extract --destination extracted

# Last stage, so a plain "docker build" and Railway use it.
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache wget \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup

COPY --from=build /workspace/extracted/lib lib
COPY --from=build --chown=appuser:appgroup /workspace/extracted/app.jar app.jar
RUN chown appuser:appgroup /app
USER appuser

# Starts the application once without a database, and saves the loaded classes in app.jsa.
# With this file it starts in about half the time and needs less memory. The values are placeholders.
RUN SPRING_PROFILES_ACTIVE=prod DB_URL=jdbc:mysql://build/none DB_USERNAME=build DB_PASSWORD=build \
    JWT_SECRET=used-only-while-building-the-image-never-at-runtime CORS_ALLOWED_ORIGINS=http://build \
    ADMIN_EMAIL=build@example.com ADMIN_PASSWORD=build \
    java -XX:+UseSerialGC -XX:ArchiveClassesAtExit=app.jsa -Xlog:cds=off -Xlog:cds+dynamic=off \
      -Dspring.context.exit=onRefresh -Dspring.flyway.enabled=false -Dspring.jpa.hibernate.ddl-auto=none \
      -Dspring.jpa.database-platform=org.hibernate.dialect.MySQLDialect \
      -Dspring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
      -jar app.jar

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

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD sh -c 'wget -qO- "http://localhost:${PORT:-8080}/actuator/health" | grep -q "\"status\":\"UP\"" || exit 1'

# Sized for 0.5 GB: 40% for the heap, the rest for classes, threads and compiled code.
# TieredStopAtLevel=1 uses only the quick compiler, which starts faster and needs less memory.
# To try other values without a rebuild, set _JAVA_OPTIONS. It wins over the values here.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=40.0", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-Xss512k", \
  "-XX:+ExitOnOutOfMemoryError", "-XX:SharedArchiveFile=/app/app.jsa", "-jar", "app.jar"]
