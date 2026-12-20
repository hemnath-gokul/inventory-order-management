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
- The client generates a key (a UUID) per order attempt and sends it in the header.
- Flyway V9 adds `idempotency_key` and `request_fingerprint` to `orders`, with a unique constraint
  on `(created_by, idempotency_key)`. Keys are scoped per user.
- `IdempotentOrderService` (not transactional itself) first looks up the key. If found and the
  SHA-256 fingerprint of the request body matches, it returns the original order with
  `Idempotent-Replayed: true`. If the body differs, it returns 422.
- If not found, it creates the order in its own transaction. When two requests with the same key
  race, the second insert hits the unique constraint, its whole transaction rolls back (no stock
  moved), and the service reads and returns the winner's order.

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
