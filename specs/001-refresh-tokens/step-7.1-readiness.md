# Step 7.1, server foundation: ready to start?

**2026-12-27. The design is complete. Not started, waits for the approval of the owner.**

**In simple words:** step 7.1 builds the guest book and the ticket machine in the back room. Nobody can use them yet, because the door stays closed (switch off).

## What it contains

| Part | Tasks | Files |
|---|---|---|
| Tests first | T003, T004, T005, T009 | New and existing tests of the server |
| Switch (off), lifetimes, `REFRESH_RECOVERY_SECONDS` | T006 | `application*.yml`, `.env.example`, one settings class |
| Clock that tests can set | T007 | `JwtService` |
| Two tables, entities, locking queries | T008 | `V11__*.sql`, `AuthSession`, `RefreshCredential`, two repositories |
| Session service: start, renew, end, clean up | T010, T013 | One new service, `AuthService` |

**Not part of it:** new routes, cookies, CSRF, the visitor's address, the web app, any variable on Vercel or Railway, a release, DATA-001.

## Ready

| Condition | State |
|---|---|
| Design decisions D1 to D13 | Approved |
| Tables, locks, window | Tested in isolation on MySQL 8.0.46 and 9.7.4, with a test program |
| Free migration number | V11, `main` ends at V10. Check again at the start |
| Green baseline | 453 server tests and 295 web tests on `a5b3e83` |
| Way back | Switch off, tables stay |

## Know before the start

1. **From the merge of 7.1 on, every later server release applies V11**, even an urgent correction. So a fresh and tested backup comes before the next release, whatever its content is. The merge alone changes nothing on Railway, because the server is released by hand.
2. **CI tests only MySQL 8.0, the live server is 9.7.** The new database tests must run on both. Proposal: the image becomes a setting of the tests, 8.0 stays the default, and 9.7 runs locally for each step. A second run in CI costs a few minutes each time and is a separate question.
3. **Local Docker:** the permanent database of the owner gets V11 only when the local server is rebuilt. The tests use throwaway databases.
4. The two tables were tested with plain SQL. The first test with Hibernate happens in this step and may show corrections.

## Finished when

- The new tests were seen failing first and pass on MySQL 8.0 and 9.7, in UTC and Asia/Kolkata.
- All existing tests pass, and the coverage gate is met.
- With the switch off, sign-in and every answer are the same as before.
- No token, digest or secret is in the test log.
- Every foreign key of V11 refuses a wrong row on both versions.
- A draft pull request is open, with nothing merged and nothing released.
