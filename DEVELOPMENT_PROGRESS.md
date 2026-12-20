# Development Progress

## Sprint 1: Concurrency safety (2026-12-20)

Stories: see `BACKLOG.md` (S1-1, S1-2, S1-3). Design: `ARCHITECTURE_DECISIONS.md` (ADR-001, ADR-002).

### What we found first
- `Product` already had `@Version` and order creation already used `SELECT ... FOR UPDATE`, so
  concurrent orders could not oversell before this sprint. The real gaps were lost updates across
  HTTP requests (stale edit forms) and duplicate orders on retry.

### Done
- Flyway `V9__order_idempotency_keys.sql`: `orders.idempotency_key`, `orders.request_fingerprint`,
  unique `(created_by, idempotency_key)`.
- `IdempotentOrderService`, `OrderRequestFingerprint`, `IdempotencyKeyReuseException` (422),
  `Idempotency-Key` header on `POST /api/orders`, `Idempotent-Replayed` response header, CORS
  allow/expose for both headers.
- `expectedVersion` on `UpdateProductRequest` and `AdjustStockRequest`; `VersionCheck` returns 409;
  `version` added to inventory list items; product update flushes so the response has the new version.
- Frontend: New Order page sends a per-attempt key (reused on retry of the same cart); Products and
  Inventory dialogs send `expectedVersion`.

### Verification (run in the dev container, 2026-12-20)
- New backend tests: 21 (unit + Testcontainers MySQL 8), all passing, including three concurrency tests
  (10 same-key retries, 20 buyers for 5 units, 8 editors with one version).
- Full backend `mvn verify`: 88 tests, 0 failures, JaCoCo coverage gate met.
- Frontend: `tsc`, ESLint, 72 Vitest tests and `vite build` passing.

### Deploy notes
- Railway does not auto-deploy; redeploy the backend after merge so Flyway applies V9.
- Vercel deploys the frontend from `main` automatically. The new frontend works with the old
  backend (the extra header and field are ignored), so deploy order does not matter.

## Sprint 2 — Recruiter demo (2026-12-20)

**Goal:** recruiters can view the live StockLedger app without the owner's password.

**Done**

- `ROLE_DEMO` role (Flyway V10) and a start-up initializer for the demo account (`DEMO_*` env vars).
- Public `GET /api/auth/demo` (is the demo on?) and `POST /api/auth/demo` (passwordless demo login).
- Backend read-only enforcement: `SecurityConfig` refuses every write from `ROLE_DEMO`; `GET` endpoints allow `DEMO`.
- Demo sees admin data: dashboard profit, all orders, reports, user list with masked emails.
- Frontend: **Try the demo** button, read-only banner, `usePermissions()` hook, write buttons hidden for the demo account.
- README: live link, demo steps and screenshots. Decision recorded as ADR-003.

**Verification**

- Backend: `mvn verify` with Testcontainers MySQL, including `DemoAccountIntegrationTest` (real security chain) and `DemoReadOnlySecurityTest`.
- Frontend: `tsc -b`, ESLint, Vitest (new tests for the login button, read-only Users, Dashboard and Inventory).

**Deploy notes**

- Railway does not auto-deploy. After merging: set `DEMO_ENABLED=true` on the backend service, then redeploy.
- Vercel deploys `main` automatically.
