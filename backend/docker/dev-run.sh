#!/bin/sh
# Development only. Compiles when a source file changes; Spring DevTools then restarts the application.
set -eu
cd /workspace

# Maven deletes all classes before it compiles. Compiling in a separate folder keeps the running
# application complete, also when the code has a mistake. The sources are copied there first,
# because reading them one by one from a Windows folder makes compiling almost three times slower.
mkdir -p /tmp/compile/src

# DevTools restarts only when this file changes, so never halfway through a copy.
export SPRING_DEVTOOLS_RESTART_TRIGGER_FILE=.restart

stamp=/tmp/last-compile
touch "$stamp"

compile_and_hand_over() {
  rm -rf /tmp/compile/src/main &&
    cp -R src/main /tmp/compile/src/main &&
    cp pom.xml /tmp/compile/pom.xml &&
    mvn -q -B -f /tmp/compile/pom.xml compile &&
    rm -rf /workspace/target/classes/* &&
    cp -R /tmp/compile/target/classes/. /workspace/target/classes/ &&
    date > /workspace/target/classes/.restart
}

watch_sources() {
  while sleep "${DEV_POLL_SECONDS:-2}"; do
    # Folders are included, so deleting a file is noticed too.
    if [ -n "$(find src/main pom.xml -newer "$stamp" -print 2>/dev/null | head -n 1)" ]; then
      touch "$stamp"
      echo "[dev] Change found. Compiling..."
      if compile_and_hand_over; then
        echo "[dev] Compiled. The application restarts now."
      else
        echo "[dev] Compile error. The previous version keeps running until you fix it."
      fi
    fi
  done
}

watch_sources &
exec mvn -B spring-boot:run -Dmaven.test.skip=true
