# Implementation Plan: Keep a cashier signed in and make logout effective

**Branch**: `001-refresh-tokens` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

Keep today's bearer token, but make it short-lived and tie it to a session row in MySQL. A protected cookie renews it. Logout and password changes end the session on the server.

## Technical Context

**Language/Version**: Java 21, TypeScript 5.9
**Primary Dependencies**: Spring Boot 3.5.16, Spring Security, JJWT 0.13.0, React 18, Axios, TanStack Query
**Storage**: MySQL 8.0, Flyway (head is V10)
**Testing**: JUnit 5, Testcontainers, JaCoCo (70% gate on services), Vitest
**Target Platform**: Railway (API and MySQL), Vercel (frontend), Docker Compose
**Constraints**: no new service, off by default, no change for existing API clients except the shorter token
**Scale/Scope**: single store, one backend instance

## Constitution Check

| Principle | Result |
|---|---|
| 1 Architecture | Pass. Stays in the modular application |
| 2 Stock and idempotency | Pass if FR-003 and FR-012 hold |
| 3 Money and time | Pass. Expiry uses UTC |
| 4 Flyway | Pass. New V11, no edits to applied versions |
| 5 Security | Pass. D1 to D8 decided. CSRF and origin checks on every cookie route |
| 6 Evidence | Pass. Baseline is green in UTC and Asia/Kolkata. See `docs/sdd/TESTING.md` |
| 7 Completion | Checked in the last phase |

## Order of work

1. Decisions are made, see [research.md](./research.md). Add an opt-in mode disabled by default.
2. Write failing regression tests. Introduce the additive schema and session service. Extend AuthService, JwtService and JwtAuthenticationFilter without changing demo authority rules. Use injected time.
3. Extend AuthController and SecurityConfig per [contracts/auth.md](./contracts/auth.md). Add the browser route `/session` and keep `/login` cookie-free (D6). Test origin and CSRF validation, the bearer-only workflow, session invalidation and no-store responses.
4. Update authApi.ts, AuthContext.tsx and axiosClient.ts. Clear legacy browser keys on cutover. Bootstrap once with CSRF and refresh. Queue simultaneous 401s behind one renewal. Exclude auth endpoints and 403s. Repeat only reads and keyed orders, and only for the same user and session (D8). Cancel stale callbacks on logout and broadcast sign-out across tabs. Persist only a non-sensitive pending-logout flag on network failure.
5. Rehearse first on isolated staging. Capture redacted evidence and compare CI results. Update API docs and client examples.

## Files affected

```text
backend/src/main/java/com/inventory/
├── config/      SecurityConfig, JwtAuthenticationFilter, JwtProperties, + session settings
├── controller/  AuthController
├── entity/      + AuthSession, RefreshCredential
├── repository/  + matching repositories
└── service/     AuthService, JwtService, UserService, + session service
backend/src/main/resources/  application*.yml, db/migration/V11__*.sql
frontend/  vercel.json, vite.config.ts
frontend/src/  api/authApi.ts, api/axiosClient.ts, context/AuthContext.tsx, pages/NewOrderPage.tsx
```

## Release order

Merging to `main` publishes the frontend at once. Railway waits for a manual redeploy. The new frontend must therefore work against the old backend (FR-015): when `/csrf` returns anything but 200 with a token, it signs in through `/login` as today. Older copies of the website keep using `/login` too. With the new backend they are signed out after 15 minutes, until the page is reloaded.

## Rollback

Stop new sessions and renewals, revoke affected sessions, clear the cookie, reject new-mode and retired legacy credentials, then require fresh sign-in. Keep additive tables. Verify old sessions cannot regain access before reopening login. Never roll back to a verifier that would accept revoked credentials. In this codebase that means changing `JWT_SECRET` as part of the rollback.
