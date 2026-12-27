# Implementation Plan: Keep a cashier signed in and make logout effective

**Branch**: `001-refresh-tokens` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

Keep today's bearer token, but make it short-lived and tie it to a session row in MySQL. A protected cookie renews it. Logout and password changes end the session on the server.

## Technical Context

**Language/Version**: Java 21, TypeScript 5.9
**Primary Dependencies**: Spring Boot 4.2.1, Spring Security, JJWT 0.13.0, React 18, Axios, TanStack Query
**Storage**: MySQL 9.7 live, 8.0 on this computer and in CI, Flyway (head is V10). The database tests of this feature run on both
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
| 5 Security | D1 to D13 decided for the design. CSRF and origin checks on every cookie route |
| 6 Evidence | Pass. Baseline is green in UTC and Asia/Kolkata. See `docs/sdd/TESTING.md` |
| 7 Completion | Checked in the last phase |

## Order of work

Seven steps, 7.0 to 7.6, one pull request each. Step 7.1 is prepared in [step-7.1-readiness.md](./step-7.1-readiness.md). Content, order and what goes live are in [architecture.md](./architecture.md#18-milestones-and-pull-requests). The tasks are in [tasks.md](./tasks.md).

## Files affected

```text
backend/src/main/java/com/inventory/
├── config/      SecurityConfig, JwtAuthenticationFilter, JwtProperties, + session settings, + visitor's address
├── controller/  AuthController
├── entity/      + AuthSession, RefreshCredential
├── repository/  + matching repositories
└── service/     AuthService, JwtService, UserService, + session service
backend/src/main/resources/  application*.yml, db/migration/V11__*.sql
frontend/  vercel.json, vite.config.ts
frontend/src/  api/authApi.ts, api/axiosClient.ts, context/AuthContext.tsx, pages/NewOrderPage.tsx
```

## Release order

Merging to `main` publishes the frontend at once. Railway waits for a manual redeploy. The new frontend must therefore work against the old backend (FR-015): when `/csrf` answers 401 (older server) or 404 (switched off), it signs in through `/login` as today. No answer or a 5xx means that the server is waking up, not that it is old. Older copies of the website keep using `/login` too. With the new backend they are signed out after 15 minutes, until the page is reloaded.

## Rollback

First choice: switch the feature off. Tokens with a session number are still checked, so nothing ended comes back. Only when an older version must run:

Stop new sessions and renewals, revoke affected sessions, clear the cookie, reject new-mode and retired legacy credentials, then require fresh sign-in. Keep additive tables. Verify old sessions cannot regain access before reopening login. Never roll back to a verifier that would accept revoked credentials. In this codebase that means changing `JWT_SECRET` as part of the rollback.
