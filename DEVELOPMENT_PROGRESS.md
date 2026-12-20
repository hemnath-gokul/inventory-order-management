# Development Progress

## Sprint 2 — Recruiter demo (2026-12-20)

**Goal:** recruiters can view the live StockLedger app without the owner's password.

**Done**

- `ROLE_DEMO` role (Flyway V10) and a start-up initializer for the demo account (`DEMO_*` env vars).
- Public `GET /api/auth/demo` (is the demo on?) and `POST /api/auth/demo` (passwordless demo login).
- Backend read-only enforcement: `SecurityConfig` refuses every write from `ROLE_DEMO`; `GET` endpoints allow `DEMO`.
- Demo sees admin data: dashboard profit, all orders, reports, user list with masked emails.
- Frontend: **Try the demo** button, read-only banner, `usePermissions()` hook, write buttons hidden for the demo account.
- README: live link, demo steps and screenshots. Decision recorded as ADR-001.

**Verification**

- Backend: `mvn verify` with Testcontainers MySQL, including `DemoAccountIntegrationTest` (real security chain) and `DemoReadOnlySecurityTest`.
- Frontend: `tsc -b`, ESLint, Vitest (new tests for the login button, read-only Users, Dashboard and Inventory).

**Deploy notes**

- Railway does not auto-deploy. After merging: set `DEMO_ENABLED=true` on the backend service, then redeploy.
- Vercel deploys `main` automatically.
