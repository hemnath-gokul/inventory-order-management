# Architecture Decisions

Short records of decisions that are not obvious from the code. Newest last.

## ADR-001: Read-only demo account for recruiters (Sprint 2, 2026-12-20)

**Context.** Recruiters should be able to explore the live StockLedger app without the owner's password, and without being able to damage the data the next visitor sees.

**Decision.**

1. **A separate `ROLE_DEMO` role** (Flyway `V10__demo_role.sql`) instead of reusing `ROLE_EMPLOYEE`. Employees can take orders and receive stock, and they cannot see admin data such as profit and reports, which is the opposite of what a demo needs.
2. **Read-only is enforced on the backend in two layers.**
   - `SecurityConfig` refuses every non-`GET`/`HEAD`/`OPTIONS` request from `ROLE_DEMO` with `403` before it reaches a controller. A new write endpoint is covered automatically.
   - `@PreAuthorize` adds `DEMO` only on `GET` endpoints. Write endpoints keep `ADMIN`/`EMPLOYEE`, so a mistake in one layer is still caught by the other.
   - The frontend hides write buttons (`usePermissions().isReadOnly`, `canWrite`), but that is only for a clean UI, never for security.
3. **"Try the demo" is a passwordless endpoint (`POST /api/auth/demo`)** rather than demo credentials shipped in the frontend bundle. Anything in a Vite bundle is public, and a button that posts nothing keeps the password out of the browser and out of the README. The endpoint returns `404` unless `DEMO_ENABLED=true`.
4. **Configuration comes from environment variables** (`DEMO_ENABLED`, `DEMO_EMAIL`, `DEMO_PASSWORD`). With no `DEMO_PASSWORD`, the account gets a random password on every start-up, so it can only be reached through the button.
5. **Safety checks.** The start-up initializer refuses to turn an existing non-demo account into the demo account. `ROLE_DEMO` cannot be assigned or edited from the Users screen. When the demo account is the viewer, staff emails (user list, "created by" on orders, purchase orders and stock movements) are masked as `o****@example.com` by `StaffEmailSerializer`, so the public demo never shows real staff addresses. Customer and supplier contacts are not masked.

**Consequences.**

- Demo views are the admin views, so the dashboard, reports and all orders look complete.
- Read-only means the demo cannot show the "create order" flow live; the README screenshots cover it.
- Demo JWTs use the normal expiry (`JWT_EXPIRATION_MS`).

**Alternatives considered.** Public demo credentials in the README (password becomes public and anyone could log in through the normal form, which mixes demo traffic into the login rate limiter); a separate demo database that resets nightly (more infrastructure on a free tier for little gain).
