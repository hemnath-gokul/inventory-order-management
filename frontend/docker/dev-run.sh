#!/bin/sh
# Development only. Refreshes node_modules when package-lock.json has changed, then starts Vite.
set -eu
cd /app

if ! cmp -s package-lock.json node_modules/.stockledger-lock; then
  echo "[dev] package-lock.json has changed. Installing packages..."
  npm ci
  cp package-lock.json node_modules/.stockledger-lock
fi

exec npm run dev -- --host 0.0.0.0
