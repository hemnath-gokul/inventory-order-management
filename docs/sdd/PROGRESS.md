# Session handoff

**Phase 5, deployment:** complete on 2026-12-24. See [Phase 5 closed](#2026-12-24-phase-5-closed) for the operational tasks that wait.
**Phase 6, reliability:** complete and live on 2026-12-24, backend and web app. See [Phase 6 live](#2026-12-24-phase-6-live). Phase 7 is not started.
**BUG-004, numbers and dates that cannot be stored:** done on 2026-12-25, merged with [pull request 45](https://github.com/hemnath-gokul/inventory-order-management/pull/45). See the [specification](../../specs/bug-004-limits/spec.md). Live since the same day, web app and server. See [BUG-004 live](#2026-12-25-bug-004-live).
**SEC-001, role rules for purchase amounts:** live since 2026-12-25, web app and server. See [SEC-001 live](#2026-12-25-sec-001-live).
**BUG-008, profit without the collected tax:** live since 2026-12-25, web app and server. See [BUG-008 live](#2026-12-25-bug-008-live).
**DEPS-003, Spring Boot 4.2.1:** live since 2026-12-26. See [Spring Boot 4.2.1 live](#2026-12-26-spring-boot-421-live) and the [specification](../../specs/deps-003-spring-boot-4/spec.md).
**BUG-007, a repeated order gets a wrong refusal:** live since 2026-12-26. See [BUG-007 live](#2026-12-27-bug-007-live) and the [specification](../../specs/bug-007-order-replay/spec.md).
**BUG-010, warning after a lost answer:** live since 2026-12-27, web app only. See the [specification](../../specs/bug-010-cart-recovery-warning/spec.md).
**Feature 001, Phase 7:** the [final architecture](../../specs/001-refresh-tokens/architecture.md) is approved in principle. Step 7.0 is under review, no feature code written. After it: T003 and T038, see [tasks.md](../../specs/001-refresh-tokens/tasks.md).
**Baseline:** 453 backend tests and 295 frontend tests on `a5b3e83`. See [TESTING.md](TESTING.md).
**Next:** see the order of work in the [roadmap](ROADMAP.md).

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
- **Live:** the web app with Zod 4, because Vercel publishes every merge. The backend change of BUG-003 followed on the same day, see [Phase 6 live](#2026-12-24-phase-6-live).

## 2026-12-24: DEPS-002, Java security patches

- **Branch:** `chore/deps-002-java-patches` from `6567d4e`, pull request [41](https://github.com/hemnath-gokul/inventory-order-management/pull/41), merged as `d40388e`.
- **Done:** [DEPS-002](../../specs/deps-002-java-patches/spec.md) T1 to T7. Four version properties and 11 tests. Corrected the Phase 6 records above, which still said "not pushed".
- **Checks:** full tests in two time zones, old and new release side by side, and a rehearsal with the production settings and disposable data.
- **Not changed:** application code, database migrations, CI, Docker files, live settings, live data.
- **Live:** since 2026-12-24, see [Phase 6 live](#2026-12-24-phase-6-live).

## 2026-12-24: Phase 6 live

- **Branch:** `docs/phase-6-live` from `d40388e`. Documents only.
- **Deployed, approved by the owner:** the backend at `d40388e`. It replaced `c865a61`. MySQL, variables, settings and database version 10 did not change.

| Part of Phase 6 | Pull request | Merged as | Live |
|---|---|---|---|
| [BUG-003](../../specs/bug-003-http-errors/spec.md), clear HTTP errors | [39](https://github.com/hemnath-gokul/inventory-order-management/pull/39) | `734e0de` | Backend |
| [DEPS-001](../../specs/deps-001-zod-4/spec.md), Zod 4 | [40](https://github.com/hemnath-gokul/inventory-order-management/pull/40) | `6567d4e` | Web app |
| [BUG-005](../../specs/bug-005-empty-numbers/spec.md), empty number fields | [42](https://github.com/hemnath-gokul/inventory-order-management/pull/42) | `a7f27d0` | Web app |
| [DEPS-002](../../specs/deps-002-java-patches/spec.md), Java security patches | [41](https://github.com/hemnath-gokul/inventory-order-management/pull/41) | `d40388e` | Backend |

| Check | Result |
|---|---|
| CI on `d40388e` | 264 backend and 215 frontend tests. Service coverage 89.93%, gate 70% |
| Backup before it | Fresh. Restored in isolation: 14 of 14 tables the same, 14 of 14 relations intact, the new backend ran on it |
| Interruption | None. One request each second during the deployment, 242 in total, all answered 200 |
| Database, checksums read directly | 13 of 14 tables the same. `users` differs only in the demo account, which the backend renews at every start |
| Records through the read-only demo | 1,459 fingerprints of records and reports, all the same |
| Wrong requests on the live server | 400, 401, 403, 404, 405, 406 and 415 as specified, 21 checks. No server error and no internal detail in a message |
| Browser | All 11 screens, order and purchase order details, stock history, notifications, CSV and phone width. No failed request, no console error |
| Speed of the server, typical product request | 33 ms, before 31 ms |
| Highest memory | Backend 440 MB, before 442 MB. MySQL 280 MB, before 269 MB |
| Sleep | Both services fall asleep. An open tab with a signed-in demo sends nothing |
| Wake-up, twice | Waking message, one health check, then each request once. The demo session survives, and one click signs in again |
| Waiting time after sleep | **32 s and 29 s, before 16 to 19 s.** See below |

- **The longer wake-up:** the program needed 16 to 24 s to start, before 12 to 15 s. The part before our own code runs also took longer, 3 to 6 s instead of 1 to 2 s. Side by side on one computer, three starts each, the new version was not slower: median 11.1 s, old version 12.8 s. So Railway's machine is the likely reason, which is not proven. Measure again in a few days. It does not block anything, because the web app waits and says so.
- **Not checked:** signing in with a password on the live site. Tests and the rehearsal cover it with the same version.
- **Rollback:** the previous deployment (`c865a61`) works with the same data. See the [Railway Free guide](../RAILWAY_FREE.md#rollback).

**Phase 6 is complete.** What stays open does not block it:

| Item | Kind | Who |
|---|---|---|
| DEPS-004: turn on Dependabot alerts | Minutes, best done now | Owner |
| BUG-004: refuse numbers and dates that cannot be stored | Defect, see [BACKLOG.md](../../BACKLOG.md) | Needs its own specification |
| Cart quantity jumps to 1 when it is cleared | Defect, visible to the user | [BACKLOG.md](../../BACKLOG.md) |
| Known findings in Java libraries that only Spring Boot 4 fixes | None was found to be usable here. See [DEPENDENCIES.md](DEPENDENCIES.md#java-libraries) | DEPS-003 |
| DEPS-003: Spring Boot 4 | A project of its own, recommended before feature 001 | Owner decides the order |
| Measure the wake-up time again | Look at it in a few days | Maintenance |
| The operational tasks of [Phase 5](#2026-12-24-phase-5-closed) | Maintenance | Owner |
| Feature 001: sessions and refresh tokens | This is Phase 7 | Not started |

**Next:** Dependabot alerts, then BUG-004 with the cart quantity, then DEPS-003, then feature 001.

## 2026-12-25: BUG-006, cart quantity

- **Branch:** `fix/bug-006-cart-quantity` from `915b203`, merged with [pull request 44](https://github.com/hemnath-gokul/inventory-order-management/pull/44).
- **Done:** [BUG-006](../../specs/bug-006-cart-quantity/spec.md) T1 to T6. Web app only.
- **Review:** new stock limits were missing for cart products on another page, search or category. Corrected on the same day.
- **Checks:** 252 frontend tests, and the cart in Chromium, Firefox and WebKit with a disposable database.
- **Found:** BUG-007, a repeated order can get a wrong refusal. In the [backlog](../../BACKLOG.md).
- **Not changed:** server, database, CI, Docker files, live settings, live data.
- **Live:** Vercel publishes the web app at once. Railway needs no new version.

## 2026-12-25: review corrections, DSA and redesign planning

- **Merged:** pull request 44 (`39156dc`), then 45 (`227df0e`). Both after an independent review with two findings, which were confirmed and corrected first.
- **Checks on `227df0e`:** the same files as the tested combination. 365 backend tests in UTC and in Asia/Kolkata, 263 frontend tests, both Vercel deployments, the live demo read only.
- **Not released at that time:** the server part of BUG-004. It went live later, see [BUG-004 live](#2026-12-25-bug-004-live).
- **Planned, nothing built:** [DSA audit](DSA_AUDIT.md), [DSA roadmap](DSA_ROADMAP.md), [UI-001](../../specs/ui-001-console-redesign/spec.md) for Phase 8.
- **Open for the owner:** the order of work in the [roadmap](ROADMAP.md), and decisions U2 to U8 (answered later on this day, see below).
- **Design only:** [refined Stockroom](../../specs/ui-001-console-redesign/refined.md) in three variants with a clickable prototype. Its own checks: 132 automatic accessibility checks, 198 page widths, 33 steps, no finding. The application did not change.

## 2026-12-25: final design of UI-001

- **Branch:** `docs/dsa-and-ui-planning`, draft [pull request 46](https://github.com/hemnath-gokul/inventory-order-management/pull/46). Documents and a prototype only. No application file changed.
- **Decided by the owner:** Dark Sidebar with parts of the other two variants, U2 to U8. See the [specification](../../specs/ui-001-console-redesign/spec.md#decisions-of-the-owner).
- **Done:** [final design](../../specs/ui-001-console-redesign/final-design.md) with a prototype of every screen, [design system](../../specs/ui-001-console-redesign/design-system.md), [screens](../../specs/ui-001-console-redesign/screens.md), [server requirements](../../specs/ui-001-console-redesign/api-requirements.md), [Phase 8 plan](../../specs/ui-001-console-redesign/phase-8-plan.md), the full [DSA roadmap](DSA_ROADMAP.md), and the order of work in the [roadmap](ROADMAP.md).
- **Checks of the prototype:** 55 workflows, 328 accessibility states and 820 widths in each of Chromium, Firefox and WebKit, and 820 zoom states in Chromium. No finding in the last run. Not checked: screen reader by hand, real phone, real people.
- **Measured:** order counts with 200,000 orders, and the products filter with 50,000 products, in a temporary database that is removed again.
- **Found:** BUG-008, profit includes the collected tax. In the [backlog](../../BACKLOG.md).
- **Decided later on this day:** U9 to U11, see the [specification](../../specs/ui-001-console-redesign/spec.md#decisions-of-the-owner), and the order of eleven steps in the [roadmap](ROADMAP.md).
- **Next:** the Railway release of pull request 45. Done, see below.

## 2026-12-25: BUG-004 live

- **Deployed, approved by the owner:** the backend at `227df0e`. It replaced `d40388e`. MySQL, variables, settings and database version 10 did not change.

| Check | Result |
|---|---|
| CI on `227df0e` | Green. 365 backend and 263 frontend tests |
| Change since the version before | 12 files of the application, all for BUG-004. No migration, library or setting |
| Backup before it | Fresh. Restored in isolation: 14 of 14 tables the same, 14 of 14 relations intact, the new backend ran on it and changed no record |
| Interruption | None. One request each second during the deployment, 130 in total, all answered 200 |
| Orders filtered from the year 9999 | **400. It was 500** |
| Orders filtered from the year 0000 | **400. It was 200** |
| Other wrong requests, signed out, demo that tries to save | 400, 401, 403, 404, 405, 406 and 415 as specified. No internal detail in a message |
| Database, checksums read directly | 13 of 14 tables the same. `users` differs only in the demo account, which the backend renews at every start |
| Records through the read-only demo | 1,459 fingerprints of records and reports, all the same |
| Browser, as demo | All 11 screens, order and purchase order details, the four reports, and the refusal of pages that are not for the demo. No console error |
| Log of the server | "No migration necessary". No warning and no error |
| Highest memory | Backend 454 MB, before 440 MB. MySQL 309 MB, before 280 MB. The limit is 500 MB |
| Sleep | The backend falls asleep about 7 minutes after the last request. **MySQL was still awake 25 minutes after its last use.** See below |
| Wake-up of the backend, once, in the web app | Waking message, one health check, ready after 12 s. Then the demo and the dashboard, every request answered 200, no console error |

- **MySQL stayed awake:** since the backup, the database container exchanges one tiny packet every ten seconds with an address of Railway. The same happened on 24 December and ended by itself after 23 minutes. Nothing of the application takes part. An open database page in the Railway dashboard is a possible reason, which is not proven. To do: close that page, then check that MySQL sleeps and measure one wake-up of both services.
- **Not checked on the live site:** the limits for orders, deliveries and cancellations, because they need a write. The tests and the isolated copy cover them. Signing in with a password was not tried either.
- **Rollback:** the previous deployment (`d40388e`) works with the same data. See the [Railway Free guide](../RAILWAY_FREE.md#rollback).
- **Specified, nothing built:** BUG-008, profit without the collected tax, and SEC-001, a correction of role permissions.
- **Next:** the owner reviews and merges [pull request 46](https://github.com/hemnath-gokul/inventory-order-management/pull/46), then step 3 of the [roadmap](ROADMAP.md).

## 2026-12-25: sleep verified, SEC-001 and BUG-008 built

- **Merged:** [pull request 46](https://github.com/hemnath-gokul/inventory-order-management/pull/46), documents only. CI on `main` is green.
- **MySQL sleeps.** The ten-second packets stopped when the Railway dashboard was closed, and MySQL shut down about 7.6 minutes later. So the open page was very probably the reason. That is one observation, not a proof. No setting was changed.

| Wake-up with both services asleep, once | Result |
|---|---|
| First request until the answer | 18.1 s, answered 200 |
| MySQL, start until ready | 1.8 s |
| Backend, start until ready | 14.0 s |
| Demo sign-in, dashboard | 0.5 s, then 0.7 to 0.8 s |
| Page opened again while signed in | Still signed in, no console error |
| Memory after it | Backend 390 MB, MySQL 206 MB |

- **SEC-001, built, not live:** the role rules for amounts are decided in one place on the server, and the web app follows them. Details follow when it is live.
- **BUG-008, built in its own branch, not live:** one rule for gross profit in the dashboard, all reports and the CSV.
- **Tests, both branches together:** 397 server tests (365 before) and 275 web tests (263 before), all green. Line coverage of the server 93.0%, of its services 91.9%. Type check, lint, production build and the npm audit without a finding. The new web app also works with the server that is live today.
- **Next:** review and release SEC-001, then BUG-008. See the [roadmap](ROADMAP.md).

## 2026-12-25: SEC-001 live

- **Deployed, approved by the owner:** [pull request 47](https://github.com/hemnath-gokul/inventory-order-management/pull/47), merged as `6c3a09a`. Vercel published the web app, and the backend was released by hand. It replaced `ac24605`. MySQL, settings, names of variables and database version 10 did not change.

| Check | Result |
|---|---|
| Merged files | The same tree as the reviewed commit `3facead` |
| CI on `6c3a09a` | Green. 383 backend and 272 frontend tests, coverage gate met. Services 91.8%, all lines 93.0%, measured on the same files |
| Backup before it | Fresh. Restored in isolation: 14 of 14 tables the same, 1,242 rows. Second copy identical |
| Interruption | None. One request each second during the deployment, 232 in total, all answered 200 |
| Database, checksums read directly | 13 of 14 tables the same. `users` differs only in the demo account, which the backend renews at every start |
| Records through the read-only demo | 1,459 fingerprints of records and reports, all the same |
| Wrong requests, signed out, demo that tries to save | 23 checks: 200, 400, 401, 403, 404, 405, 406 and 415 as specified. No internal detail in a message |
| Browser, as demo | All 11 screens and a purchase order. No console error |
| Log of the server | "No migration necessary". No warning and no error |
| Highest memory | Backend 407 MB, MySQL 253 MB. The limit is 500 MB |
| Sleep and wake-up | Both were asleep within about 8 minutes after the last use. First answer after 22.5 s, before 18.1 s. MySQL ready in 1.7 s, backend in 14.8 s. One measurement |

- **Roles, checked on an isolated copy of the live data, not on the live site:** employees get the cost price, unit cost, line total and total of purchase orders empty, on every address that carries them. They get 403 for reports and for saving a product. Administrators keep all amounts and can save. The copy ran this version together with BUG-008.
- **Not checked on the live site:** signing in as an employee or as an administrator, because the passwords belong to the owner.
- **Rollback:** the previous deployment works with the same data.

## 2026-12-25: BUG-008 checked again on the new `main`

- **Branch:** `fix/bug-008-gross-profit`, [pull request 48](https://github.com/hemnath-gokul/inventory-order-management/pull/48), with `main` merged into it. No conflict. The application files are the same as the combination that was tested before: 397 backend and 275 frontend tests.
- **Profit, on an isolated copy of the live data:** worked out separately from the raw rows, 167 completed orders, 24 with a discount. The sales report by day, week and month, all 88 days, the CSV, 34 products, 6 categories and the month on the dashboard agree. The rounded product rows add up to 0.01 more than the exact total, as the [specification](../../specs/bug-008-profit-tax/spec.md#limits) says.
- **Past records:** nothing is written. Every business table had the same checksum after the new version had read it. Every sold line has a cost, so the limit for very old orders does not matter here.
- **Next:** the owner approves merge and release of BUG-008. Then step 5 of the [roadmap](ROADMAP.md).

## 2026-12-25: BUG-008 live

- **Deployed, approved by the owner:** [pull request 48](https://github.com/hemnath-gokul/inventory-order-management/pull/48), merged as `0b402cd`. Vercel published the web app, and the backend was released by hand. It replaced `6c3a09a`. MySQL, settings, names of variables and database version 10 did not change.

| Check | Result |
|---|---|
| Merged files | The same tree as the reviewed commit `448df45` |
| CI on `0b402cd` | Green. 397 backend and 275 frontend tests, coverage gate met, npm audit without a finding |
| Backup before it | Fresh. Restored in isolation: 14 of 14 tables the same. Second copy identical |
| Interruption | None. One request each second during the deployment, 139 in total, all answered 200 |
| Database, checksums read directly | 13 of 14 tables the same. `users` differs only in the demo account, which the backend renews at every start |
| Records through the read-only demo | 1,459 fingerprints. Only the three reports with profit changed, as planned |
| Wrong requests, signed out, demo that tries to save | 23 checks, all as specified |
| Browser, as demo | Dashboard, both sales tabs of the reports, products and purchase orders. No console error |
| Log of the server | "No migration necessary". No warning and no error |
| Highest memory | Both services stayed below their limit of 500 MB |
| Sleep and wake-up | Both were asleep about 7 minutes after the last use. First answer after 13.9 s, and 28.0 s with the version before on the same evening. One measurement each |

**Profit on the live site:** the dashboard, the sales report, its CSV and the categories now show the same amount. The part that disappeared is exactly the collected tax, and in the categories exactly the discounts. The 34 products differ by 0.01 because single rows are rounded. The amounts themselves are kept privately.

- **Not checked on the live site:** signing in as an employee or as an administrator. The hidden amounts were checked field by field on an isolated copy with the same application files, and by the tests in CI.
- **DEPS-003, tried again in a throwaway copy:** the code of this release passes all 397 tests on Spring Boot 4.2.1, coverage 93.0%. SEC-001 and BUG-008 added seven files to the change. Nothing was migrated.
- **Next:** the owner approves step 5 of the [roadmap](ROADMAP.md), Spring Boot 4.

## 2026-12-26: Spring Boot 4.2.1

- **Branch:** `chore/deps-003-spring-boot-4` from `0b402cd`. The owner approved the development and a draft pull request, not the merge and not the release.
- **Done:** T001 to T013 of the [tasks](../../specs/deps-003-spring-boot-4/tasks.md).
- **Tests:** 424 backend tests, 27 of them new. 275 frontend tests, unchanged. Two time zones, MySQL 8.0 and 9.7.4. Coverage as before.
- **Found and corrected:** simultaneous stock changes tried to create the same low-stock notice, the public health answer got new fields, and text after the JSON was refused. All three have a test.
- **Compared with 3.5.16:** 813 requests, the API description, the database, profit, 73 page views, speed, memory, recovery and the way back. The differences are in the [specification](../../specs/deps-003-spring-boot-4/spec.md#differences-that-remain).
- **Not changed:** database, security rules, Dockerfile, workflows, web app, live settings.
- **Not checked:** everything that only Railway can show, see the [limits](../../specs/deps-003-spring-boot-4/spec.md#limits).
- **New in the backlog:** BUG-009 and DEPS-006. BUG-007 was not touched.
- **Next:** review of the draft pull request.

## 2026-12-26: Spring Boot 4.2.1 live

- **Deployed, approved by the owner:** [pull request 49](https://github.com/hemnath-gokul/inventory-order-management/pull/49), merged as `e69a2f0`, the same files as the reviewed commit `a65c682`. The backend was released by hand and replaced `0b402cd`, which is the version to go back to. MySQL, settings, names of variables and database version 10 did not change.
- **CI on `e69a2f0`:** green. 424 backend and 275 frontend tests, coverage gate met, npm audit without a finding. Both Vercel builds are ready.
- **Backup before it:** fresh, restored in isolation, 14 of 14 tables the same, second copy identical. Spring Boot 4 started on that copy without a migration and gave the same 1,459 answers as the live server.
- **Live checks:** no interruption, data, profit and error answers identical, no warning in the log. The numbers are in the [specification](../../specs/deps-003-spring-boot-4/spec.md#live-results).
- **Sleep and wake-up:** both were asleep about 6 minutes after the last request. The first answer came after 16.7 s, and the session from before the sleep was still valid. One measurement.
- **Not checked on the live site:** signing in as an employee or administrator, see the specification.
- **Next:** the owner approves BUG-007, step 6 of the [roadmap](ROADMAP.md). It is specified and not started.

## 2026-12-26: BUG-007 corrected

- **Branch:** `fix/bug-007-order-replay` from `e69a2f0`, together with the documents of the Spring Boot release above. Draft pull request. Not merged, not live.
- **Measured first:** with stock for one order, 40 of 40 simultaneous repeats were told "not enough stock" although the order was saved. After the correction, 40 of 40 get the saved order. Stock was taken once every time, before and after.
- **Changed:** one class, `IdempotentOrderService`. After a business refusal it looks for the saved order once more, in a new transaction. No change of the database, settings, roles, the API description or the web app.
- **Tests:** 453 backend tests, 29 of them new, and 276 frontend tests, 1 of them new. Each new test for the defect failed before the correction. Coverage gate met, 93.1% of the lines.
- **Cost:** a new order needs the same 10 queries as before. Only a refused order with a key needs 3 more.
- **Open:** question B1 in the [specification](../../specs/bug-007-order-replay/spec.md#question-for-the-owner), a warning in the web app.
- **Next:** review of the draft pull request. Merge and release each need approval.

## 2026-12-26: BUG-007 merged, BUG-010 built

- **Merged, approved by the owner:** [pull request 50](https://github.com/hemnath-gokul/inventory-order-management/pull/50) as `a5a250d`, the same files as the reviewed commit `66ce907`. **Not released:** the live server still runs `e69a2f0`.
- **CI on `a5a250d`:** green. 453 backend and 276 frontend tests, coverage gate met, npm audit without a finding. Both Vercel builds are ready. Railway did not deploy by itself.
- **BUG-010:** branch `feat/cart-recovery-warning` from `a5a250d`, a separate draft pull request. After a lost answer the New Order page warns, repeats with the original key, and asks before a second order. Only the web app changes.
- **Tests:** 294 frontend tests, 18 of them new. 16 checks in Chromium with the real server on an isolated copy. Firefox and WebKit were not checked.
- **Accepted limit of BUG-007:** a customer who is switched off in the same moment, see the [backlog](../../BACKLOG.md).
- **Next:** the owner approves the release of `a5a250d`, and reviews the draft pull request. Phase 7 needs its own approval.

## 2026-12-27: BUG-007 live

- **Deployed, approved by the owner:** `a5a250d`, late on 2026-12-26. The backend was released by hand and replaced `e69a2f0`, which is the version to go back to. MySQL, settings, names of variables and database version 10 did not change.
- **Backup before it:** fresh, restored in isolation, 14 of 14 tables the same, second copy identical.
- **Live checks:** no interruption, data, profit and error answers identical, no error in the log and only the known warning of Flyway. What was checked live and what only on an isolated copy is in the [specification](../../specs/bug-007-order-replay/spec.md#live-results).
- **BUG-010:** final review against the released version. One correction: when a repeat finds out that the session has expired, the message says that the order may have been saved. 295 frontend tests, and Chromium, Firefox and WebKit. Still a draft pull request, not merged.
- **Phase 7:** a proposal is with the owner. Nothing is built.
- **Next:** the owner reviews the draft pull request, and decides about Phase 7.

## 2026-12-27: BUG-010 live, architecture of Phase 7

- **Merged, approved by the owner:** [pull request 51](https://github.com/hemnath-gokul/inventory-order-management/pull/51) as `a5b3e83`, the same files as the reviewed commit `a8d8abd`. Vercel published it, both builds are ready. Railway did not deploy: the server still runs `a5a250d`.
- **CI on `a5b3e83`:** green. 453 backend and 295 frontend tests, coverage gate met, npm audit without a finding.
- **Live check, only reading:** the demo opens every checked page, no message in the console, the new text is in the published file, and a sign-out empties the tab. The demo cannot open New Order, so the warning itself was not seen live.
- **Feature 001:** branch `docs/001-final-architecture`, only documents. [Final architecture](../../specs/001-refresh-tokens/architecture.md), comparison for D9, SQL of V11, corrected task list. The SQL was tested on throwaway MySQL 9.7.4 and 8.0.46. No code, no migration, no setting changed.
- **New in the backlog:** DATA-001, a foreign key that MySQL 9.7 does not check. No wrong data.
- **Next:** the owner decides D9, D12, V11 and the test for D11. Then T036.

## 2026-12-27: Phase 7, step 7.0

- **Approved in principle by the owner:** approach C for D9, D10, D12, the two tables of V11, the address test of D11, protected cookies, one person for each browser. Only step 7.0 may start.
- **D9 measured:** an honest token comes back after at most 5 seconds in everyday cases, 9.5 on a very slow network without saved files. Recommendation: 10 instead of 30 seconds.
- **V11 tested:** rotation, window, ending and cleanup at the same time on throwaway MySQL 8.0.46 and 9.7.4. No wrong result and no deadlock.
- **D11 done:** through plain forwarding the server sees Vercel, not the visitor. New decision D13, new task T038. Two devices on separate connections, a computer and an iPhone on mobile data, got two different codes, and the test cookie worked on both. The preview branch is removed.
- **DATA-001 corrected:** MySQL 9.6 and later are affected. The additional index that the backlog proposed does **not** repair it. See the [specification](../../specs/data-001-order-creator-key/spec.md).
- **Nothing changed:** no code, no migration, no setting, no release. The preview branch of the test is never merged.
- **D9 and D13 approved for the design by the owner.** D9: 10 seconds, no second chance once a session has ended, strict rotation as a setting, checked in several browsers and on a real phone before it is switched on (T039). D13: behaviour with a missing, wrong and changed secret, change and way back are [written down](../../specs/001-refresh-tokens/contracts/vercel-proxy.md#4-change-the-secret), and the real Vercel variable is tested first (T040).
- **Clarified:** the repeat of a renewal is not cut off after 5 seconds, because a sleeping server needs longer to wake up.
- **Next:** the owner reviews [pull request 52](https://github.com/hemnath-gokul/inventory-order-management/pull/52) and decides about [step 7.1](../../specs/001-refresh-tokens/step-7.1-readiness.md).

## 2026-12-27: Phase 7, step 7.1

- **Built, switch off:** V11 with two tables, session service (open, renew, end, clean up), calculated renewal tokens, one clock for tokens, own lifetime for the demo. Nothing changes for a person.
- **Difference from the plan:** the session service uses SQL directly, like the login limit, not Hibernate entities. Every decision must be made on rows read after the lock.
- **Found while testing:** a password change read the open sessions from an old snapshot and could miss one that opened a moment before. It now reads them with a lock, and a test proves it.
- **Tests:** 492 server tests, 39 of them new, on MySQL 8.0. The session tests also on 9.7.4 (`-Dtest.mysql.image=mysql:9`). Three safeguards were removed on purpose, and the tests failed each time.

## 2026-12-27: Phase 7, step 7.2

- **Built, switch off:** `/csrf`, `/session`, `/refresh` and `/logout`, the session check at every request, ending all sessions after a password change, a reset or a disabled account, and the visitor's address (D13). Switched off, the new routes answer 404 and everything else is as before.
- **Found while testing:** the CSRF rule first compared the text of the address, so an encoded letter (`/%72efresh`) would have passed. It now matches like the controller, and a test proves it.
- **Tests:** in `BrowserSessionIntegrationTest`, `ClientAddressTest` and the existing security tests. Six safeguards were removed on purpose, and the tests noticed each one.

## 2026-12-27: Phase 7, steps 7.3 and 7.4

- **7.3, one address:** `vercel.json` forwards `/api` with the secret header, Vite does it for local work. It must not be merged before the server of 7.2 is live and the variable is tested (T040).
- **7.4, web app:** `browserSession.ts` signs in with the cookie, renews only when somebody does something, signs out in all tabs, and finishes an unconfirmed sign-out at the next visit. It is used only when `VITE_API_BASE_URL` is empty **and** the server has sessions switched on. Otherwise the app signs in as before.
- **Found while testing:** the demo could start while an earlier sign-out was still unconfirmed. Now the sign-out must succeed first.
- **Tests:** 309 web tests, 14 of them new, with the whole app against a small pretend server.

## 2026-12-27: Phase 7, step 7.5

- **Proof:** 13 cases each in Chrome and Edge against an isolated copy, both ways back rehearsed. Results in [TESTING.md](TESTING.md#phase-7-sessions).
- **Open before step 7.6:** Firefox, WebKit and a real phone (T039), the variable on a Vercel preview (T040), and the owner's approval for each production step.

## 2026-12-27: lists, order lines and DATA-001

- **Built as draft pull requests:** selection lists beyond 100 entries ([60](https://github.com/hemnath-gokul/inventory-order-management/pull/60)), the order list in two steps ([61](https://github.com/hemnath-gokul/inventory-order-management/pull/61)), DATA-001 with migration V12 ([62](https://github.com/hemnath-gokul/inventory-order-management/pull/62)), order lines without needless comparisons ([63](https://github.com/hemnath-gokul/inventory-order-management/pull/63)). Numbers in the [DSA roadmap](DSA_ROADMAP.md#results).
- **Honest price:** the search by order number is slower than before with 200,000 orders, 436 ms instead of 306 ms.
- **DATA-001:** without V12, 2 of 3 new tests fail on MySQL 9. With it they pass on 8.0 and 9.7.4. Not applied to the live database.

## 2026-12-27: Phase 8, the redesign

- **Built as draft pull requests 64 to 72**, one or two milestones each, every one on top of the one before: foundation, layout, sign-in and dashboard, products and stock, orders, customers and purchasing, reports and users, corrections from the check of all pages, dark theme with README and pictures.
- **Kept:** all addresses, roles and permissions, the recovery of an unclear order (BUG-007, BUG-010), and the server. The redesign needs no change of the server and no migration.
- **Two changes of libraries:** the font Geist comes from the own site, and the chart library is removed.
- **Found while checking:** the component library takes the outline away when a button is reached with the keyboard. It is back.
- **For the backlog:** the sample data writes today's stock movements in an order that does not follow the time, so the stock account of a sample product can look wrong. Real movements are not affected.
- **Everything together:** all branches merged on one computer without conflict, 545 server tests on both MySQL versions, 434 web tests, sessions in four browsers, and the way back to the live version.
- **Checks and what is missing:** [TESTING.md](TESTING.md#phase-8-redesign).

## 2026-12-27: server release with V11 and V12

- **Approved by the owner, merged in this order:** [55](https://github.com/hemnath-gokul/inventory-order-management/pull/55), [56](https://github.com/hemnath-gokul/inventory-order-management/pull/56), [61](https://github.com/hemnath-gokul/inventory-order-management/pull/61), [63](https://github.com/hemnath-gokul/inventory-order-management/pull/63), [62](https://github.com/hemnath-gokul/inventory-order-management/pull/62). `main` is `8d4c6e4`, the same files as the tested combination. CI passed on this commit.
- **Before the merge:** a new backup, restored and compared, 14 of 14 tables with the same rows and checksums. On a restored copy: both migrations, 1,459 records the same, no order with an unknown creator, roles, one order for six equal requests, and the way back to the version before.
- **Live, sessions switched off:** both migrations applied in 0.23 s. All 87 requests during the change answered. 1,459 records, all profit figures and all error answers are the same as before. Of the 14 old tables, 12 have the same checksums. The migration list has two more entries, and `users` differs, because the demo account gets a new random password at every start. The two new tables are empty.
- **Sleep:** asleep about 7 minutes after the last request, first answer after 14.7 s, the session from before the sleep still valid. Memory at most 454 MB.
- **Not checked on the live site:** a sign-in as employee or administrator, and creating an order. Both were checked on the restored copy, because the live data must not be changed.
- **Next:** pull request 60, see below.

## 2026-12-27: selection lists live (DSA-01)

- **Approved by the owner and merged:** [pull request 60](https://github.com/hemnath-gokul/inventory-order-management/pull/60) as `0a94be1`. Only the web app changed. Both Vercel projects published it.
- **Found before the merge:** a field with an "All …" entry put its old name back over the text being typed, so the search looked for the wrong text. The unit tests had tried typing only without such an entry. Four new tests failed before the correction and pass now.
- **Tests:** a throwaway database with 205 customers and 130 suppliers, categories and products. Search with the keyboard only, a kept choice after a search without result, an order for customer 187, filters, the product window, purchase orders and an employee, in Chrome, Firefox and WebKit.
- **For the redesign:** pull requests 64 to 72 were built on the version with the fault. They need this correction before they are merged.
- **Next:** the secret on a Vercel preview (T040), see below.

## 2026-12-27: the proxy secret on a preview (T040)

- **Tested with a throwaway value:** Vercel adds the protected variable to forwarded requests, a value from outside is replaced, and a wrong or missing secret is never accepted. It is in no public file, answer or log. [Results](../../specs/001-refresh-tokens/contracts/vercel-proxy.md#result-of-t040-27-december-2026).
- **The live server was not contacted**, and nothing was merged. The temporary branch is deleted.
- **New in the backlog:** OPS-002, nobody can sign in at the second Vercel address. UI-002, the redesign needs the correction of the selection fields.
- **Clean-up checked on 2026-12-28:** no test variable and no test branch is left.
- **OPS-002 decided:** the second address redirects to the main website. The rule is in the draft pull request 57.
- **Next:** the secret on both servers, see below.

## 2026-12-28: the proxy secret is set in production

- **Approved by the owner.** The owner created the secret and saved it on Vercel (main project, production only) and on Railway. No value was shown or stored in this project.
- **A restart does not load a new variable on Railway,** only a new deployment does. So the same commit `8d4c6e4` was deployed again, after a backup that was restored and compared.
- **Proof without the value:** a demo sign-in with a wrong proxy header writes a warning only if the server has a secret. No warning before, a warning after.
- **Unchanged:** data, profit, error answers, permissions. No migration. The new sessions are still switched off.
- **Not proven yet:** that both values are equal. The first request through the website shows it.
- **Next:** pull request 57, see below.

## 2026-12-28: forwarding and redirect live (step 7.3)

- **Approved by the owner and merged:** [pull request 57](https://github.com/hemnath-gokul/inventory-order-management/pull/57) as `82eb005`. Both Vercel projects published it. The server was not deployed.
- **Both secrets are equal.** A sign-in through the website shows the address of the visitor and no warning. The same request through a preview without the secret shows an address of Vercel and a warning.
- **Two real visitors:** a home connection and mobile data gave two different, correct addresses, through the website and directly. Invented address headers changed nothing.
- **Login limit**, on an isolated copy of the live server code: visitor A is locked after five wrong passwords, visitor B can still sign in to the same account. A direct caller with a new invented address each time is locked too. No wrong password was sent to the live server.
- **Same answers as the direct way:** orders, CSV export, errors and the read-only demo. The extra time was at most about 40 ms. Nothing is cached.
- **The second address redirects** to the same page of the main website, tried on a computer and a phone (OPS-002).
- **Unchanged:** the page still calls the server directly, and the new sessions are switched off.
- **Still open before the page uses the forwarding:** a request that waits for the wake-up of the server.
- **Next:** pull requests 58 and 59, see below.

## 2026-12-28: the web part of the sessions is live, switched off (steps 7.4 and 7.5)

- **Approved by the owner and merged:** pull requests [58](https://github.com/hemnath-gokul/inventory-order-management/pull/58) as `8d2a23f` and [59](https://github.com/hemnath-gokul/inventory-order-management/pull/59) as `f038de6`, each with green checks. Both Vercel projects published each merge. The server was not deployed.
- **Nothing changes for a person.** On an isolated copy with the live server version, in Chrome, Firefox and WebKit: sign-in, reload, sign-out, roles, and an order whose answer was lost. It is saved once, also after a reload.
- **Live, only with the demo:** sign-in, reload, search, sign-out, and New Order, which the demo cannot open. The page calls the server directly and asks for no session.
- **First request after the server slept, through the website:** answered after 21 seconds, no error and no repeat needed.
- **Redesign prepared:** `main` is merged into pull request [72](https://github.com/hemnath-gokul/inventory-order-management/pull/72). One conflict, the search correction of pull request 60 is kept. See the [test record](TESTING.md).
- **Not checked on the live site:** a sign-in with a password after the merge, and creating an order.
- **Next, each with its own approval:** the redesign, then the change of `VITE_API_BASE_URL` together with step 7.6.

## 2026-12-28: the new design is live (Phase 8)

- **Approved by the owner and merged:** pull request [72](https://github.com/hemnath-gokul/inventory-order-management/pull/72) as `aa06f5d`, one release with milestones 8.1 to 8.10. All checks green, the same files as tested, both Vercel projects published it.
- **Only the web app.** The server, the database, the settings and the way to sign in did not change.
- **Checked live** with the read-only demo on three screens, see the [test record](TESTING.md). Nothing was saved.
- **Real phone:** the owner looked at it on an iPhone, no problem reported.
- **Open, not blocking:** UI-003 (names of some buttons, for voice control) and UI-004 (a screen reader by hand).
- **Not checked on the live site:** a sign-in with a password and creating an order. The isolated copy covers both.
- **Way back:** the deployment before this one stays available on Vercel.
- **Next, with its own approval:** step 7.6, the new sessions.
