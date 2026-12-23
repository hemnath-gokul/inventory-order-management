# Evidence and gaps

Checked on 2026-12-23 against local HEAD `a137d0c`, which equals `main` and `origin/main`. The pack was written from the same commit.

## Pack assumptions

| Assumption in the pack | Result |
|---|---|
| Spring Boot is 3.5.16, README said 3.4 | Correct. README fixed |
| No refresh or logout route | Correct. No controller has one |
| CSRF is disabled for the bearer setup | Correct |
| The access token is copied to `sessionStorage` | Correct |
| A non-login 401 signs the user out | Correct |
| 24-hour default access token | Correct in code. The value deployed on Railway was not checked |
| Java 21 and Node 20 in CI | Correct |
| Evidence includes a Failsafe summary | Wrong. The project uses Surefire only |
| Low-stock alerts, CSV export and stock history are future work | Partly wrong. They exist, see [ROADMAP.md](ROADMAP.md) |
| Same-origin proxy is the preferred topology | Not in place in production. See [research.md](../../specs/001-refresh-tokens/research.md) |
| `CLAUDE.md` is a project file | `.gitignore` excludes it on purpose. Shared rules now live in `AGENTS.md` |

Request flow: React → Axios bearer header → Spring Security → controller → service → repository → MySQL. Flyway owns schema changes.

## Problems found

| ID | Problem | Effect | Where it belongs |
|---|---|---|---|
| P1 | Frontend and API are on different sites | Session cookies would not work in production | 001, decision D1 |
| P2 | A password change or reset leaves old tokens valid until they expire | A stolen token outlives the change | 001 |
| P3 | Two unreliable baseline tests | False alarms | Small fix before 001, see [TESTING.md](TESTING.md) |
| P4 | The dashboard uses Indian business days. `ReportService` date ranges and `OrderService` order numbers use UTC days | A sale at 02:00 in India counts as today on the dashboard and yesterday in reports | Separate bug fix, before 007 |
| P5 | `escapeCsv` quotes text but does not neutralize spreadsheet formulas | A product name starting with `=` could run as a formula in Excel | 007 |
| P6 | `npm audit`: 9 findings, 3 critical. Only `zod` (high) ships to users. The rest are test and build tools | Fixes need major upgrades | Separate maintenance task |
| P7 | No tests for `AuthContext.tsx` or `axiosClient.ts` | 001 changes both | 001, T021 |

P2, P4 and P5 come from reading the code. They were not reproduced.

## Not checked

Railway and Vercel settings, production data, real browser sessions, backups, Node 20 locally.
