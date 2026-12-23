# Infrastructure: one permanent Docker environment

**ID:** INFRA-001. **Created:** 2026-12-24, against `cec3c74`. Separate from pull request 35.

## Problem

`localhost:3000` showed an old application without the demo login. `GET /api/auth/demo` answered 401.

The containers came from a second copy of the repository, `C:\Inventory & Order Management System`. That copy stopped at commit `6042281` (12 December 2026), and its images were built at 00:43 that day. The demo login was added on 21 December (`5cc823d`). The old backend has no such address, and unknown addresses need a login, hence 401.

Three things let this go unnoticed:

1. Compose named the project after its folder, so each copy of the repository made its own images and its own database.
2. `docker compose up` reuses an existing image. It does not notice that the code has changed.
3. Nothing showed which commit an image was built from.

## Requirements

- **DK-01** One Compose project, `stockledger`, whatever the folder is called. Fixed container, image and volume names.
- **DK-02** Frontend on 3000, backend on 8080, MySQL on 3307, reachable only from this computer by default.
- **DK-03** Existing data is kept. A backup is restored and compared before anything is replaced.
- **DK-04** Every image carries its Git commit, version and build time. The backend shows them at `/actuator/info` and the frontend at `/version.json`. Neither shows secrets, paths or settings.
- **DK-05** The start script compares each image with the current code and rebuilds an outdated one.
- **DK-06** Two modes share one database: development (hot reload) and production-like (compiled files, Nginx, packaged JAR).
- **DK-07** The backend and frontend use the same business time zone, from one setting.
- **DK-08** No script deletes a volume or runs a prune command.
- **DK-09** Login rules, demo restrictions, CORS checks and security headers are not weakened.
- **DK-10** `docker compose up --build` still works on a fresh clone without the scripts.

## Out of scope

Railway, Vercel, GitHub Actions, application features, MySQL 9, and joining data from different databases.

## Rollback

Stop the new project and start the old containers again. Their database volume is never opened by the new project. Reverting the branch restores the old files.
