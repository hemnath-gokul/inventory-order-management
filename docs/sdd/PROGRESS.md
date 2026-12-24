# Session handoff

**Phase 5, deployment:** complete on 2026-12-24. See [Phase 5 closed](#2026-12-24-phase-5-closed) for the operational tasks that wait.
**Phase 6, reliability:** all code is merged. The web app part (Zod 4, BUG-005) is live. The backend part (BUG-003, DEPS-002) waits for one backend deployment. See [what is left](#2026-12-24-what-is-left-before-phase-6-can-be-closed). Phase 7 is not started.
**Feature 001:** specification approved, no feature code written. It starts at task T003, see [tasks.md](../../specs/001-refresh-tokens/tasks.md).
**Baseline:** 264 backend tests and 215 frontend tests. See [TESTING.md](TESTING.md).

Append after each session: date, branch, HEAD, completed IDs, changed files, checks and evidence, blockers, next task. Never store token samples. Finished sprints are summarized in [DEVELOPMENT_PROGRESS.md](../../DEVELOPMENT_PROGRESS.md).

## 2026-12-23: SDD setup

- **Branch and HEAD:** `docs/stockledger-sdd` from `a137d0c`, in a separate worktree. Not committed.
- **Left out:** the untracked `StockLedger-SDD/` folder in the main checkout. It was not changed.
- **Completed task IDs:** none. T002 is partly done: the baseline is recorded but not green in every time zone.
- **Added:** `.specify/`, `AGENTS.md`, `docs/sdd/`, `specs/001-refresh-tokens/`. Local only: `CLAUDE.md`, `.claude/skills/`.
- **Edited:** `README.md`, `CONTRIBUTING.md`, `BACKLOG.md`, `docs/deployment.md`. Facts and links only.
- **Blockers:** decisions D1 to D4.

## 2026-12-23: baseline stabilization

- **Branch and HEAD:** `docs/stockledger-sdd` from `a137d0c`. Not committed, pushed or deployed.
- **Done:** BUG-001 (business days), BUG-002 (CSV safety), three unreliable tests, 8 of 9 npm findings.
- **Decisions:** D1 to D4 accepted. The Vercel proxy is prepared in a document only.
- **Not changed:** database migrations, CI, Docker Compose, `vercel.json`, `pom.xml`, live settings.
- **Not checked:** the fixed screens in a real browser, Maven dependency vulnerabilities, live settings.
- **Open:** D5 to D8, approval of the constitution, `zod` 4, P1, P2, P7 and the general case of P8 in [AUDIT.md](AUDIT.md).

## 2026-12-24: decisions approved and work committed

- **Branch:** `docs/stockledger-sdd` from `a137d0c`. Committed locally in six commits, see `git log a137d0c..docs/stockledger-sdd`. Not pushed or deployed.
- **Completed task IDs:** T001, T002.
- **Decisions:** constitution 1.0.0 ratified. D5, D7 and D8 accepted as recommended. D6 is stricter than recommended: browser sign-in needs CSRF protection too.
- **Review:** no application code changed after the 2026-12-23 checks. BUG-003 was confirmed and added to [BACKLOG.md](../../BACKLOG.md). The `zod` upgrade path was tried in a throwaway copy, see [DEPENDENCIES.md](DEPENDENCIES.md).
- **Not checked:** the fixed screens in a real browser, Maven dependency vulnerabilities, live settings.

## 2026-12-24: permanent Docker environment

- **Branch:** `chore/docker-environment` from `cec3c74`. Committed locally, not pushed. Pull request 35 was not changed.
- **Done:** [INFRA-001](../../specs/infra-001-docker-environment/spec.md) T1 to T14.
- **Data:** restored from a verified backup into the volume `stockledger_mysql_data`. The original volume was not changed.
- **Not checked:** the setup on macOS or Linux, and on a computer that has never downloaded the base images.
- **Cleanup:** the old containers, images and network were removed with the owner's approval. The original database volume and all backups are kept.
- **Recovery:** the old environment cannot be started again. Its data can be restored in two tested ways, see [Recovery](../../specs/infra-001-docker-environment/spec.md#recovery).
- **Open:** a decision, later, on the original volume. Nothing depends on it.

## 2026-12-24: Railway Free

- **Branch:** `perf/railway-free` from `f0a978c`. Committed locally, not pushed. Pull request 35 and `chore/docker-environment` were not changed.
- **Done:** [INFRA-002](../../specs/infra-002-railway-free/spec.md), checked locally.
- **Checks:** backend 168 of 168 in Asia/Kolkata and in UTC, frontend 98 of 98. Details are in the specification.
- **Not checked:** sleeping and waking on Railway itself.
- **Not changed:** live settings, live data, database migrations.
- **Next:** the owner approves the steps in the [Railway Free guide](../RAILWAY_FREE.md#order-of-deployment).

## 2026-12-24: safer database restore

- **Branch:** `chore/docker-environment`, pull request 36. Pull request 35 is merged.
- **Found in review, and confirmed:** the restore script saved the current data while the backend was still running. In a test with constant writes, 22 saved records were lost. A damaged file also emptied the database and left the backend stopped.
- **Done:** DK-11 in [INFRA-001](../../specs/infra-001-docker-environment/spec.md). `scripts/tests/docker-restore.test.ps1` failed 11 checks with the old script and passes with the new one.
- **Second review, also confirmed:** a backup with only the version table was accepted and replaced all data. A database without a volume was overwritten. A program with connections of a moment lost 33 saved records, and made both the restore and the way back fail.
- **Done after it:** DK-12 to DK-14. 21 checks failed with the script from `5cdb4f7`. All 68 pass now. The eight backups with data on the owner's computer, versions 7 and 10, pass the completeness check.
- **Limits:** see "What the script cannot do" in the [Docker guide](../DOCKER_GUIDE.md#backup-and-recovery).
- **Not checked:** PowerShell 7. The test needs Docker and Windows, so it does not run in CI.

## 2026-12-24: requests belong to their session

- **Branch:** `perf/railway-free`, pull request 37. `chore/docker-environment` was merged into it, without rewriting history.
- **Found in review, and confirmed:** a request that waited for the server took the token of whoever was signed in after the wait. An order of one user was sent as the next user. A late 401 could also sign out the next user, and the next user could briefly see cached data.
- **Done:** RF-10 in [INFRA-002](../../specs/infra-002-railway-free/spec.md), with 11 new tests.
- **Checks:** frontend 109 of 109.
- **Not changed:** the backend, live settings, live data.

## 2026-12-24: live on Railway with sleeping

- **Branch:** `docs/railway-free-results` from `c865a61`. Documents only. Pull requests 35, 36 and 37 are merged.
- **Done, approved by the owner:** steps 1, 2, 4, 5 and 8 of the [Railway Free guide](../RAILWAY_FREE.md#order-of-deployment). MySQL and the backend were deployed, and the backend runs commit `c865a61`.
- **Before it:** a fresh backup, restored in isolation. All 14 tables matched.
- **Data:** all business records are the same as before, compared through the read-only demo. Database version 10, no migration.
- **Live site:** all screens, date filters, both CSV exports, notifications and phone width checked through the read-only demo. No failed request and no console error. Five attempts to change data were refused with 403.
- **Sleeping:** both services sleep and wake. Times and memory are in [INFRA-002](../../specs/infra-002-railway-free/spec.md#on-railway-itself).
- **Found:** an open MySQL page in Railway keeps MySQL awake.
- **Not checked:** signing in as an administrator on the live site, and memory on the Free plan.

## 2026-12-24: Phase 5 closed

The deployment work is complete. These operational tasks are deferred. They need the owner, not new code.

| Task | When | How |
|---|---|---|
| Move to the Railway Free plan | When the trial ends | [Guide](../RAILWAY_FREE.md#order-of-deployment), step 3 |
| Check memory under the Free limit of 0.5 GB | After the move | Compare with [INFRA-002](../../specs/infra-002-railway-free/spec.md#on-railway-itself) |
| Remove the MySQL public endpoint | Owner's decision | Guide, step 7 |
| Sign in as an administrator on the live site | Any time | Guide, step 6 |
| Back up the live database regularly, and test a restore | Before every deployment, and on a schedule the owner chooses | Guide, step 1. Backups never go into the repository |

## 2026-12-24: BUG-005, empty number fields

- **Branch:** `fix/bug-005-empty-numbers` from `6567d4e`, which already contains the Phase 6 work below.
- **Done:** [BUG-005](../../specs/bug-005-empty-numbers/spec.md) T1 to T6. Web app only, no server change.
- **Checks:** 215 frontend tests, and every number field in a real browser with a disposable database. The product, stock and order forms also in Firefox and WebKit.
- **Not changed:** database, server code, CI, Docker files, live settings, live data.
- **Merged and live:** pull request [42](https://github.com/hemnath-gokul/inventory-order-management/pull/42), `a7f27d0`. All 11 screens of the live site were opened through the read-only demo.

## 2026-12-24: Phase 6, HTTP errors and Zod 4

- **Branches:** `fix/bug-003-http-errors` and `chore/deps-001-zod-4`, both from `44bcd5b`. Merged on 2026-12-24 as pull requests [39](https://github.com/hemnath-gokul/inventory-order-management/pull/39) (`734e0de`) and [40](https://github.com/hemnath-gokul/inventory-order-management/pull/40) (`6567d4e`). Each can be reverted without the other.
- **Done:** [BUG-003](../../specs/bug-003-http-errors/spec.md) T1 to T9. DEPS-001 has its specification on its own branch.
- **Checks:** both branches alone and together. The forms were compared in a real browser with the old and the new version.
- **Found:** BUG-004 in [BACKLOG.md](../../BACKLOG.md), and more on the other branch.
- **Not changed:** database migrations, CI, Docker files, live settings, live data.
- **Live:** the web app with Zod 4, because Vercel publishes every merge. The backend change of BUG-003 is **not** deployed yet, so the live server still answers some wrong requests with 500.
- **Next:** one backend deployment for BUG-003 and DEPS-002 together, after a fresh backup.

## 2026-12-24: DEPS-002, Java security patches

- **Branch:** `chore/deps-002-java-patches` from `6567d4e`, pull request [41](https://github.com/hemnath-gokul/inventory-order-management/pull/41). Not deployed.
- **Done:** [DEPS-002](../../specs/deps-002-java-patches/spec.md) T1 to T7. Four version properties and 11 tests. Corrected the Phase 6 records above, which still said "not pushed".
- **Checks:** full tests in two time zones, old and new release side by side, and a rehearsal with the production settings and disposable data.
- **Not changed:** application code, database migrations, CI, Docker files, live settings, live data.
- **Not checked:** the live server, because nothing was deployed.
- **Next:** the backend deployment.

## 2026-12-24: What is left before Phase 6 can be closed

| Item | Needed to close Phase 6? | Who |
|---|---|---|
| Deploy the backend once for BUG-003 and DEPS-002, after a fresh and tested backup | **Yes** | Owner approves |
| Check the live site, sleep, wake-up and memory after it, and record the results here | **Yes** | After the deployment |
| DEPS-004: turn on Dependabot alerts | No, but it takes minutes and is best done now | Owner |
| BUG-004: refuse numbers and dates that cannot be stored | No. Nothing wrong is saved | Its own specification |
| Cart quantity jumps to 1 when it is cleared | No | [BACKLOG.md](../../BACKLOG.md) |
| DEPS-003: Spring Boot 4 | No. A project of its own, recommended before feature 001 | Owner decides the order |
| Feature 001: sessions and refresh tokens | No. This is Phase 7 | Not started |
