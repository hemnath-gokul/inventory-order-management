# StockLedger Constitution

Engineering principles, version 1.0.0.

1. Keep Java 21, Spring Boot, MySQL and React/TypeScript in the existing modular application. Controllers validate DTOs and delegate. Services enforce business rules and transactions. Repositories own persistence.
2. Save stock changes and ledger entries atomically. Preserve product locks, expectedVersion conflicts and order idempotency. A repeat checkout must never remove inventory twice.
3. Preserve INR arithmetic using BigDecimal and Asia/Kolkata business dates. Use UTC instants for session expiry. Keep historic sale prices independent of catalog edits.
4. Use new Flyway migrations. Never rewrite applied versions. Rehearse upgrade and rollback with disposable MySQL data. Keep Hibernate schema validation.
5. Enforce access on the server, including demo restrictions. Never log secrets. Preserve origin validation, login throttling, request identifiers and restricted management endpoints.
6. Each feature needs observable acceptance criteria, mapped checks and documented compatibility. Verify backend, frontend and changed contracts. Maintain the existing JaCoCo gate.
7. Complete means tests recorded, acceptance criteria demonstrated, documentation current and rollback described. Record exceptions and their consequences in docs/sdd/DECISIONS.md before changing a rule.

## Governance

These principles apply to every feature plan. CONTRIBUTING.md holds the day-to-day coding rules. Accepted decisions go to ARCHITECTURE_DECISIONS.md.

**Amendments**: the project owner approves every change. Raise the major version when a principle is removed or redefined, the minor version when one is added, and the patch version for wording. Update the date below and note the change in docs/sdd/DECISIONS.md.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
