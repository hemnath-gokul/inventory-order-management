# Tasks: Keep a cashier signed in and make logout effective

**Input**: `specs/001-refresh-tokens/`
**Tests**: required. Write them first and see them fail.
**Format**: `[ID] [P?] [Story] Description`. `[P]` can run in parallel. The pack's original T01 to T08 are shown on each phase.

Paths: `BE` is `backend/src/main/java/com/inventory`, `BT` is `backend/src/test/java/com/inventory`, `FE` is `frontend/src`.

## Phase 1: Decisions and baseline (pack T01)

- [x] T001 Get owner answers for D1 to D8 in research.md and record them in docs/sdd/DECISIONS.md. Done 2026-12-24
- [x] T002 Record branch, HEAD, migration head and a green baseline in docs/sdd/TESTING.md. Done 2026-12-24

**Checkpoint**: D1 to D13 are made, D9 and D13 on 2026-12-27. **Before T003:** the owner approves step 7.1. Its content is in [step-7.1-readiness.md](step-7.1-readiness.md).

- [x] T035 Compare the approaches for D9, write the final architecture and correct these documents. Done 2026-12-27. Window measured, tables and locks tested on MySQL 8.0 and 9.7
- [x] T036 Check the visitor's address on a Vercel preview, before any code (D11). Done 2026-12-27. Plain forwarding hides the visitor, so T038 is new. Two devices on separate connections, a computer and an iPhone on mobile data, got two different codes, and the test cookie worked on both.

## Phase 2: Foundation (pack T02, T03)

- [x] T003 [P] Failing token tests: session claim, expiry boundary, idle limit, separate demo expiry, calculated next token in BT/service/JwtServiceTest.java (FR-010, FR-013)
- [x] T004 [P] Failing tests of the session service: sign-in, renewal and account state in BT/AuthSessionIntegrationTest.java. The tests of the routes come with T014 and T015, because every pull request must be green (FR-001, FR-002, FR-005)
- [x] T005 [P] Tests that a disabled user and a changed role apply to an existing token in BT/AuthAndUserIntegrationTest.java. These should pass today (FR-005)
- [x] T006 Add the off-by-default switch, the lifetimes and `REFRESH_RECOVERY_SECONDS` (10, allowed 0 to 30, 0 is strict) in BE/config, application.yml, application-prod.yml and .env.example (FR-010, FR-013, D9)
- [x] T007 Inject a Clock into BE/service/JwtService.java (FR-010)
- [x] T008 Add the V11 migration, entities and locking repositories per data-model.md (FR-002, FR-006)
- [x] T009 Failing rotation, replay and rollback tests on MySQL 8.0 and 9.7 in BT/RefreshRotationConcurrencyTest.java: repeat after 9 and 10 seconds, successor already used, no second chance after a sign-out, a password change, a reset or a disabled account, a repeat moves no time, setting 0 is strict, no token in the log, ten at once, and every foreign key refuses a wrong row (FR-006, D9)

## Phase 3: Sessions on the server (pack T04)

- [x] T010 [US1] Session service: issue, rotate, revoke, purge in BE/service (FR-001, FR-002, FR-006)
- [x] T011 [US2] Check session state in BE/config/JwtAuthenticationFilter.java, with the demo exception (FR-004, FR-007)
- [x] T012 [US1] Return 503 on database failure during authentication (FR-014). Already true for reading the user. Extend it to the session check
- [x] T013 [US1] Create the session in its own short writing transaction, after the password check, in BE/service/AuthService.java (FR-001)

## Phase 4: HTTP contract (pack T05)

- [x] T014 [US2] Failing two-client logout and password tests in BT/AuthSessionIntegrationTest.java (FR-004, FR-005, FR-011)
- [x] T015 [US1] Add /csrf, /session and /refresh in BE/controller/AuthController.java (FR-002, FR-015)
- [x] T016 [US2] Add /logout (FR-004)
- [x] T017 [US2] Revoke sessions in AuthService.changePassword, UserService.resetPassword and when an account is disabled (FR-005, FR-011)
- [x] T018 [US2] Permit /csrf, /session, /refresh and /logout before the write rule in BE/config/SecurityConfig.java (FR-004)
- [x] T019 [US2] CSRF and strict origin checks on /session, /refresh and /logout, and a new CSRF token after sign-in and logout, in BE/config/SecurityConfig.java (FR-008, D6)
- [x] T020 [US3] Prove in BT/DemoAccountIntegrationTest.java that /demo never sets, reads or clears a cookie. The browser logs a regular user out before starting the demo, which is tested with T023 (FR-007, D6)

- [x] T033 [US2] Write before T019. Failing tests in BT/CsrfAndOriginIntegrationTest.java: each cookie route with no token, a wrong token, a foreign origin and a missing origin gives 403 and changes nothing (FR-008)
- [x] T034 [US4] Bearer-only tests in BT/ApiClientAuthIntegrationTest.java: /login sets no cookie, ignores one that is sent, needs no CSRF token, shares the login limit with /session, and its token stops after an admin reset (FR-008, FR-011, D5)

- [x] T038 [US2] Failing tests first, then the visitor's address in BE/config: `x-vercel-forwarded-for` only with the correct `PROXY_SHARED_SECRET` or, during a change, `PROXY_SHARED_SECRET_PREVIOUS`, else as today. All cases of the table in architecture.md, section 16. Used by the login limit and the log. Never log the secret (FR-016, D13). Released **before** T027
- [x] T040 [US2] Test the real Vercel variable on a preview that is never merged, with a throwaway value: it arrives as header, a value from outside is replaced, and it is not in the built files. **Before T027.** Creating the variable needs its own approval (FR-016, D13). Done 2026-12-27, results in [vercel-proxy.md](contracts/vercel-proxy.md#result-of-t040-27-december-2026)

## Phase 5: Browser (pack T06)

- [x] T021 [P] [US1] Failing tests in FE/__tests__/axiosClient.test.ts and AuthContext.test.tsx. Neither file exists yet (FR-002, FR-006, FR-015)
- [x] T022 [US1] Add session calls to FE/api/authApi.ts
- [x] T023 [US1] Start-up renewal and in-memory token in FE/context/AuthContext.tsx, removing legacy keys (FR-001, FR-002)
- [x] T024 [US1] Cross-tab coordination, sign-out broadcast and same-person check (FR-006, FR-012)
- [x] T025 [US1] One shared renewal in FE/api/axiosClient.ts. Renew before sending when less than 30 seconds are left, and never by a timer (D10). Wait 5 seconds for a renewal and repeat it once. Do not cut off the repeat, the server may be waking up. A renewal is not a new session, so running requests and the kept order stay. Repeat reads, and orders only under the four D8 conditions (FR-003, FR-006)
- [x] T026 [US2] Offline messages and pending logout (FR-009)
- [x] T027 [US1] Same-origin routing in frontend/vite.config.ts and frontend/vercel.json (D1). **Before T021, after T040, and after T038 is live**, as its own pull request. Vercel adds the secret header

## Phase 6: Checkout proof (pack T07)

- [x] T028 [P] [US1] Expired-token checkout with database counts in BT/IdempotencyAndVersionIntegrationTest.java (FR-003)
- [x] T029 [P] [US1] Same key and body after renewal, and no replay as another user or in another session, in FE/__tests__/NewOrderPage.test.tsx (FR-003, FR-012)

## Phase 7: Verify and document (pack T08)

- [x] T030 Run all of quickstart.md and record AC01 to AC16 in docs/sdd/TESTING.md
- [x] T031 Rehearse both ways back on a restored backup: switch off, and the older version with a new JWT_SECRET
- [x] T032 Update README, docs/deployment.md (with the change of the secret and the way back) and the Postman collection, and add the ADR to ARCHITECTURE_DECISIONS.md
- [ ] T039 Lost answer, reload during a renewal, two tabs and sign-out in Chromium, Firefox, WebKit **and on a real phone**, against an isolated copy with HTTPS. How the phone reaches the copy without a purchase is decided in 7.5. **Before T037** (D9). Chrome, Edge, Firefox and WebKit are done, see [TESTING.md](../../docs/sdd/TESTING.md#the-whole-stack-together). The phone is open
- [ ] T037 Switch on, only after T039: backup, Railway variables, sign-in by the owner as employee and administrator, comparison. Needs its own approval

## Dependencies

Phases run in order, except T027, which comes before T021. The pull requests 7.0 to 7.6 are in [architecture.md](architecture.md#18-milestones-and-pull-requests). T027 needs T038 and T040. T037 needs T039. T010 needs T008. T011 needs T007 and T010. T015 to T019 need T010. T033 comes before T019. T034 needs T015. T023 to T026 need T015 and T016. T028 needs T011.
