# Verification record

| Check | Baseline (2026-12-23, `a137d0c`) | After 001 | Evidence to capture |
|---|---|---|---|
| Maven clean verify, UTC like CI | **Pass**: 106 of 106 | Not run | Surefire and JaCoCo summaries |
| Maven clean verify, Indian time | **Fail**: 105 of 106, see B1 | Not run | Same |
| JaCoCo service line coverage | **89.15%** (937 of 1051), gate is 70% | Not run | `backend/target/site/jacoco` |
| Flyway on an empty MySQL 8.0 | **Pass**: V1 to V10 | Not run | Schema versions |
| Frontend lint | **Pass** | Not run | Exit code |
| Frontend tests | **Unreliable**: 76 of 77, then 77 of 77 twice, see B2 | Not run | Counts |
| Frontend build | **Pass**: 1,427.52 kB JS, 420.56 kB gzip | Not run | Bundle size |
| Concurrent checkout | **Pass**, existing automated tests only | Not run | Order count and ledger delta |
| Browser session lifecycle | Not run, feature does not exist | Not run | Browser and origin configuration, redacted observations |
| Migration rollback | Not run | Not run | Schema versions and retained rows |

Setup: Windows 11, Java 21, Docker 29.10.1, disposable Testcontainers MySQL. Local Node was **24.14**, while CI uses 20. GitHub CI passed for the same commit on 2026-12-21.

There is no Failsafe plugin. All backend tests, including integration tests, run through Surefire.

## Known baseline problems

**B1. `ReportIntegrationTest` depends on the computer's time zone.** The application switches to UTC in `main()`. Tests do not go through `main()`, so they save local time. In India after 18:30, a new order looks like it belongs to tomorrow and "today's sales" is 0. Proof: at 22:42 IST the test failed alone, and the same code passed with the JVM in UTC. This is a test setup problem. Workaround: set `JAVA_TOOL_OPTIONS=-Duser.timezone=UTC`.

**B2. `ReorderSuggestionsPage.test.tsx` line 61 has a timing race.** The page draws the rows, then selects them a moment later. The test does not wait, so it can read "0 selected" on a busy computer. It failed once while the backend suite was running, then passed 3 times alone and twice in the full suite.

Append command, commit, date, result and sanitized evidence per run. Record skipped checks separately.
