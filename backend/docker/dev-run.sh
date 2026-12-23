#!/bin/sh
# Development only. Compiles when a source file changes; Spring DevTools then restarts the application.
set -eu
cd /workspace

stamp=/tmp/last-compile
touch "$stamp"

watch_sources() {
  while sleep "${DEV_POLL_SECONDS:-2}"; do
    # Folders are included, so deleting a file is noticed too.
    if [ -n "$(find src/main pom.xml -newer "$stamp" -print 2>/dev/null | head -n 1)" ]; then
      touch "$stamp"
      echo "[dev] Change found. Compiling..."
      if mvn -q -B compile; then
        echo "[dev] Compiled. The application restarts now."
      else
        echo "[dev] Compile error. The previous version keeps running until you fix it."
      fi
    fi
  done
}

watch_sources &
exec mvn -B spring-boot:run -Dmaven.test.skip=true
