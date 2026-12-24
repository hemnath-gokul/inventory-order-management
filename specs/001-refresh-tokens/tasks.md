# Tasks: Keep a cashier signed in and make logout effective

**Input**: `specs/001-refresh-tokens/`
**Tests**: required. Write them first and see them fail.
**Format**: `[ID] [P?] [Story] Description`. `[P]` can run in parallel. The pack's original T01 to T08 are shown on each phase.

Paths: `BE` is `backend/src/main/java/com/inventory`, `BT` is `backend/src/test/java/com/inventory`, `FE` is `frontend/src`.

## Phase 1: Decisions and baseline (pack T01)

- [x] T001 Get owner answers for D1 to D8 in research.md and record them in docs/sdd/DECISIONS.md. Done 2026-12-24
- [x] T002 Record branch, HEAD, migration head and a green baseline in docs/sdd/TESTING.md. Done 2026-12-24

**Checkpoint**: all decisions are made. Phase 2 can start.

## Phase 2: Foundation (pack T02, T03)

- [ ] T003 [P] Failing token tests: session claim, expiry boundary, separate demo expiry in BT/service/JwtServiceTest.java (FR-010, FR-013)
- [ ] T004 [P] Failing login, renewal and account-state tests in BT/AuthSessionIntegrationTest.java (FR-001, FR-002, FR-005)
- [ ] T005 [P] Tests that a disabled user and a changed role apply to an existing token in BT/AuthAndUserIntegrationTest.java. These should pass today (FR-005)
- [ ] T006 Add the off-by-default switch and lifetimes in BE/config, application.yml, application-prod.yml and .env.example (FR-010, FR-013)
- [ ] T007 Inject a Clock into BE/service/JwtService.java (FR-010)
- [ ] T008 Add the V11 migration, entities and locking repositories per data-model.md (FR-002, FR-006)
- [ ] T009 Failing rotation, replay and rollback tests on MySQL in BT/RefreshRotationConcurrencyTest.java (FR-006)

## Phase 3: Sessions on the server (pack T04)

- [ ] T010 [US1] Session service: issue, rotate, revoke, purge in BE/service (FR-001, FR-002, FR-006)
- [ ] T011 [US2] Check session state in BE/config/JwtAuthenticationFilter.java, with the demo exception (FR-004, FR-007)
- [ ] T012 [US1] Return 503 on database failure during authentication (FR-014). Already true for reading the user. Extend it to the session check
- [ ] T013 [US1] Create the session in a writing transaction in BE/service/AuthService.java (FR-001)

## Phase 4: HTTP contract (pack T05)

- [ ] T014 [US2] Failing two-client logout and password tests in BT/AuthSessionIntegrationTest.java (FR-004, FR-005, FR-011)
- [ ] T015 [US1] Add /csrf, /session and /refresh in BE/controller/AuthController.java (FR-002, FR-015)
- [ ] T016 [US2] Add /logout (FR-004)
- [ ] T017 [US2] Revoke sessions in AuthService.changePassword and UserService.resetPassword (FR-005, FR-011)
- [ ] T018 [US2] Permit /csrf, /session, /refresh and /logout before the write rule in BE/config/SecurityConfig.java (FR-004)
- [ ] T019 [US2] CSRF and strict origin checks on /session, /refresh and /logout, and a new CSRF token after sign-in and logout, in BE/config/SecurityConfig.java (FR-008, D6)
- [ ] T020 [US3] Prove in BT/DemoAccountIntegrationTest.java that /demo never sets, reads or clears a cookie. The browser logs a regular user out before starting the demo, which is tested with T023 (FR-007, D6)

- [ ] T033 [US2] Write before T019. Failing tests in BT/CsrfAndOriginIntegrationTest.java: each cookie route with no token, a wrong token, a foreign origin and a missing origin gives 403 and changes nothing (FR-008)
- [ ] T034 [US4] Bearer-only tests in BT/ApiClientAuthIntegrationTest.java: /login sets no cookie, ignores one that is sent, needs no CSRF token, shares the login limit with /session, and its token stops after an admin reset (FR-008, FR-011, D5)

## Phase 5: Browser (pack T06)

- [ ] T021 [P] [US1] Failing tests in FE/__tests__/axiosClient.test.ts and AuthContext.test.tsx. Neither file exists yet (FR-002, FR-006, FR-015)
- [ ] T022 [US1] Add session calls to FE/api/authApi.ts
- [ ] T023 [US1] Start-up renewal and in-memory token in FE/context/AuthContext.tsx, removing legacy keys (FR-001, FR-002)
- [ ] T024 [US1] Cross-tab coordination, sign-out broadcast and same-person check (FR-006, FR-012)
- [ ] T025 [US1] One shared renewal in FE/api/axiosClient.ts. Repeat reads, and orders only under the four D8 conditions (FR-003, FR-006)
- [ ] T026 [US2] Offline messages and pending logout (FR-009)
- [ ] T027 [US1] Same-origin routing in frontend/vite.config.ts and frontend/vercel.json (D1)

## Phase 6: Checkout proof (pack T07)

- [ ] T028 [P] [US1] Expired-token checkout with database counts in BT/IdempotencyAndVersionIntegrationTest.java (FR-003)
- [ ] T029 [P] [US1] Same key and body after renewal, and no replay as another user or in another session, in FE/__tests__/NewOrderPage.test.tsx (FR-003, FR-012)

## Phase 7: Verify and document (pack T08)

- [ ] T030 Run all of quickstart.md and record AC01 to AC15 in docs/sdd/TESTING.md
- [ ] T031 Rehearse rollback, including the JWT_SECRET change
- [ ] T032 Update README, docs/deployment.md and the Postman collection, and add the ADR to ARCHITECTURE_DECISIONS.md

## Dependencies

Phases run in order. T010 needs T008. T011 needs T007 and T010. T015 to T019 need T010. T033 comes before T019. T034 needs T015. T023 to T026 need T015 and T016. T028 needs T011.
