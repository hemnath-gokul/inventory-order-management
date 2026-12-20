# Backlog

Work is planned in short sprints. Each story has acceptance criteria (AC) that the tests check.
Status: `Done`, `In progress`, `To do`.

## Sprint 1: Concurrency safety (2026-12-20)

Sprint goal: two people using the app at the same moment, or a flaky network, can never corrupt
stock or create duplicate orders.

### S1-1 Stop lost updates on products and stock counts — Done

> As an admin, I want the app to warn me when someone else changed a product after I opened it,
> so that I don't silently overwrite their change with old data.

AC:
1. `PUT /api/products/{id}` and `POST /api/inventory/adjust` accept an optional `expectedVersion`.
2. If `expectedVersion` differs from the current version, the API returns 409 Conflict with a
   message telling the user to reload, and nothing is changed.
3. If two saves with the same version race, exactly one wins and the others get 409.
4. Requests without `expectedVersion` behave as before (backward compatible).
5. The product response returns the new version after a save; the inventory list returns `version`.
6. The Products edit dialog and the Inventory adjust dialog send the version they displayed.

Tests: `ProductServiceTest.update_rejectsStaleExpectedVersionWithConflict`,
`IdempotencyAndVersionIntegrationTest` (product 409, stock adjust 409 after a sale),
`IdempotencyAndOptimisticLockConcurrencyTest.eightEditorsWithSameVersion_onlyOneSaveWinsAndOthersGetConflict`.

### S1-2 Make order creation safe to retry — Done

> As a cashier, I want a double-click or a network retry on "Place Order" to create only one order,
> so that a customer is never charged twice and stock is not removed twice.

AC:
1. `POST /api/orders` accepts an optional `Idempotency-Key` header (1-100 chars: letters, digits, `-_.:`).
2. A repeat with the same key and the same body returns the original order (201, header
   `Idempotent-Replayed: true`) and does not create an order or move stock.
3. The same key with a different body returns 422 Unprocessable Entity.
4. Keys are scoped per user: two users can use the same key without clashing.
5. Ten simultaneous requests with one key create exactly one order and one stock movement.
6. A malformed key returns 400. Requests without a key behave as before.
7. The New Order page sends a key, reuses it when the same cart is retried, and uses a new key when
   the cart changes.

Tests: `IdempotentOrderServiceTest`, `OrderRequestFingerprintTest`,
`IdempotencyAndVersionIntegrationTest`,
`IdempotencyAndOptimisticLockConcurrencyTest.tenRetriesWithSameIdempotencyKey_createOneOrderAndRemoveStockOnce`,
`NewOrderPage.test.tsx` (key reuse).

### S1-3 Prove concurrent orders cannot oversell — Done

> As the shop owner, I want stock to never go below zero, even when many people buy the last units
> at the same moment.

AC:
1. 20 concurrent orders for 1 unit each against 5 units in stock: exactly 5 succeed, 15 get
   "insufficient stock" (409), and final stock is 0.

Tests: `IdempotencyAndOptimisticLockConcurrencyTest.twentyBuyersForFiveUnits_neverOversell`,
existing `OrderConcurrencyTest` and `InventoryConcurrencyTest`.

## Later (not planned yet)

- Show a "Reload" button in the 409 toast that refetches the product and reopens the dialog.
- Apply `expectedVersion` to purchase order receiving and customer/supplier edits.
- Purge idempotency keys older than N days if the orders table grows large (today keys live on the
  order row, so they cost one indexed column).
- Read-only demo account for recruiters (handled outside this sprint).
