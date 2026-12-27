# Architecture Decisions

Short records of important design choices: the context, the decision, and what we gave up.

## ADR-001: Optimistic locking across HTTP requests with `expectedVersion` (2026-12-20)

**Context.** `Product` already had a JPA `@Version` column (since V3), and order creation already
takes pessimistic row locks (`SELECT ... FOR UPDATE`, in ascending product id order) so concurrent
orders cannot oversell. But `@Version` only protects transactions that overlap in time. An admin
who opened the edit form five minutes ago sends values read in an earlier request. The server
loaded a fresh row, so the version always matched and the admin silently overwrote any change made
in between (the "lost update" problem). The same happened with an absolute stock count
("set quantity to 10") after a sale.

**Decision.** The client sends back the version it displayed as `expectedVersion`. The service
compares it with the current version and throws `ConflictException` (409) if they differ
(`VersionCheck`). The existing `@Version` still guards the small window between that check and
the commit; Hibernate's `ObjectOptimisticLockingFailureException` is also mapped to 409.
`ProductService.update` now uses `saveAndFlush` so the response carries the new version.

**Why optimistic here, pessimistic for orders.** Product edits are rare and conflicts are a human
problem (show a message, let them reload). Holding a database lock while a person types would be
wrong. Order creation is short, frequent and must succeed when stock exists, so blocking briefly
on a row lock is better than failing and retrying.

**Trade-offs.** `expectedVersion` is optional, so old clients keep working but are not protected.
Any change to the product row bumps the version, including the low-stock alert flag, so a rare
false 409 is possible; the user just reloads.

## ADR-002: Idempotency-Key on POST /api/orders, stored on the order row (2026-12-20)

**Context.** Creating an order removes stock. If the response is lost (timeout, double click,
mobile network), the client cannot know whether the order was created. Retrying could create a
duplicate order and remove stock twice.

**Decision.** Follow the IETF `Idempotency-Key` header draft (also used by Stripe):
- The client generates a key (a UUID) per order attempt and sends it in the header. Until the result is
  known, the web app keeps the attempt in the tab, for this user only, and asks before a changed cart
  gets a new key ([BUG-010](specs/bug-010-cart-recovery-warning/spec.md)).
- Flyway V9 adds `idempotency_key` and `request_fingerprint` to `orders`, with a unique constraint
  on `(created_by, idempotency_key)`. Keys are scoped per user.
- `IdempotentOrderService` (not transactional itself) first looks up the key. If found and the
  SHA-256 fingerprint of the request body matches, it returns the original order with
  `Idempotent-Replayed: true`. If the body differs, it returns 422.
- If not found, it creates the order in its own transaction. When two requests with the same key
  race, the second insert hits the unique constraint, its whole transaction rolls back (no stock
  moved), and the service reads and returns the winner's order.
- The second request can also be refused before its insert: it waits for the product lock, and then
  the winner has taken the stock. So after a business refusal (too little stock, inactive product and
  similar) the service looks for the key once more, and returns the winner's order if there is one.
  Otherwise the first refusal stands. This lookup needs a new transaction, because the refused one
  still has its older picture of the data (added 2026-12-26, [BUG-007](specs/bug-007-order-replay/spec.md)).

**Alternatives considered.**
- *Separate `idempotency_keys` table* storing the full response: more general (works for any
  endpoint), but needs its own entity, expiry job and response serialization. Not needed while
  only one endpoint is idempotent.
- *Redis with a TTL*: no Redis in this stack (Railway MySQL only); adds infrastructure and a
  second source of truth that can disagree with MySQL.
- *In-memory map*: lost on restart and wrong with more than one instance.

**Trade-offs.** Keys never expire (they live as long as the order), which is fine at this scale.
The replay returns the order's current state, not a byte-for-byte copy of the first response; for
example, if the order was completed in between, the replay shows COMPLETED.

## ADR-003: Read-only demo account for recruiters (Sprint 2, 2026-12-20)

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

## ADR-004: Let the live demo sleep instead of keeping it awake (2026-12-24)

**Context.** The demo must run on Railway Free: 0.5 GB per service and $5 of usage a month. Always on, even the smaller version costs more than that. Railway puts a service to sleep only when it sends nothing.

**Decision.**

1. The backend closes unused database connections after 30 seconds, and keeps none open.
2. The backend waits up to three minutes at start-up for a database that is still waking.
3. No database answers `503` with `Retry-After`, never `401` or `500`.
4. In the frontend, one health check waits for the server and all other requests queue behind it. A login or an order is therefore sent once, after the server is awake.
5. The unread alerts refresh when the page changes, not every minute. An open tab must not keep the server awake.
6. Java uses 40% of the memory for data, the simple garbage collector, the quick compiler and a class archive made during the image build.
7. Because requests can now wait for minutes, each one belongs to the session it was made in. When the user signs out or changes, waiting requests are cancelled and never sent with another user's token.

**Consequences.** The first visitor after a quiet period waits. The first request after 30 quiet seconds opens a new database connection. A visitor who stays on one page sees new alerts only after moving to another page. The image is about 120 MB larger.

**Alternatives considered.** A regular ping to keep the server awake (uses up the $5 and defeats the purpose); a native image (much less memory, but a long build and a risk for Hibernate and Flyway); another host (a second migration of live data for the same limits).

## ADR-005: Sessions with rotating refresh tokens in MySQL (2026-12-27)

**Status:** built and switched off. **Problem:** one token for a whole day, readable by scripts, and nobody could end it early.

**Decision:** a short access token in memory, and a refresh token in a cookie that scripts cannot read. Each refresh token works once. MySQL keeps one row for each session, and every request checks it.

- **MySQL instead of Redis:** no further service on a free plan. The check replaces the query for the user and costs nothing measurable.
- **The next token is calculated from the one before.** So a lost answer can be repeated for 10 seconds and gives the same token, and the database never stores a token.
- **SQL instead of Hibernate entities:** each decision is made on rows that are read after the lock.
- **Renewal only when somebody does something.** A timer would keep the sleeping server awake.

**Price:** pages and API must share one address, so Vercel forwards `/api`. Two tabs can no longer have two different people. Details: [architecture](specs/001-refresh-tokens/architecture.md).
