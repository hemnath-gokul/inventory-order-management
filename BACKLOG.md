# Backlog

Work is planned in short sprints. Each story has acceptance criteria (AC) that the tests check.
Status: `Done`, `In progress`, `To do`.

This file records finished sprints and small follow-ups. Larger planned features are in
[docs/sdd/ROADMAP.md](docs/sdd/ROADMAP.md).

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
   the cart changes. After a lost answer it asks first (BUG-010).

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
- Read-only demo account for recruiters (done in Sprint 2, US-201 to US-203).

### BUG-003: Client mistakes return 500 instead of 4xx — Done

> As an API client, I want a clear 4xx error when my request is wrong, so that I do not mistake it for
> a server failure.

Fixed on 2026-12-24. The measurements, the error contract and the tests are in the
[specification](specs/bug-003-http-errors/spec.md).

- [x] Every wrong request in the specification returns its 4xx status in the usual `ErrorResponse` shape.
- [x] The message names the parameter, but does not repeat its value or show a Java class name.
- [x] Real server errors still return 500. Valid requests are unchanged.

### BUG-004: Numbers and dates that cannot be stored — Done

> As an API client, I want a clear answer when a number is too large to be stored, so that I can correct it.

Fixed on 2026-12-25. The limits, the boundary matrix and the tests are in the
[specification](specs/bug-004-limits/spec.md).

- [x] A stock, order total, price or date that cannot be stored returns 400, names the field and the limit.
- [x] Nothing is saved, also when only one of several lines does not fit.
- [x] Real conflicts, such as too little stock, still return 409.

**Open for the owner:** lower limits for the business, for example for one order or one purchase order.

### Keep the cart after a forced login — Not started

Left out of feature 001 on purpose (decision D7). Rules for whoever builds it: never restore a cart
for a different user, clear it on logout, and check prices and stock again before ordering.

### BUG-005: An empty number field is saved as 0 — Done

> As a stock keeper, I want an empty field to be refused, so that I do not wipe a stock count by accident.

Fixed on 2026-12-24. Every number field, its rule and the browser results are in the
[specification](specs/bug-005-empty-numbers/spec.md).

- [x] An empty target quantity, unit price or reorder level gets a message, and nothing is sent.
- [x] An empty cost price is saved as "not known". A typed 0 stays 0.
- [x] Text that the browser cannot read as a number is refused.
- [x] A discount with more than two decimals is refused, however it is written.

### BUG-006: Cart quantity jumps to 1 when it is cleared — Done

> As a cashier, I want the quantity to stay as I type it, so that I do not order 13 pieces instead of 3.

Fixed on 2026-12-25. The rules, the tests and the browser results are in the
[specification](specs/bug-006-cart-quantity/spec.md).

- [x] The field may be empty while typing. No quantity is put in that nobody chose.
- [x] An empty, wrong or too large quantity has a message and blocks Place Order.
- [x] When the stock drops during checkout, the typed quantity stays and the new limit is shown.
- [x] A double click sends one request.
- [x] The new limit is shown for every product in the cart, not only for those on the shown page.

### BUG-007: A repeated order can be told "not enough stock" although it was saved — Done

Found on 2026-12-25 while checking BUG-006. Older than it. Two requests with the same `Idempotency-Key` arrive at the same
moment. The second one looks for a saved order before the first one is finished, waits for the stock, and is then refused with
409. It happened in 37 of 40 tries when the stock was enough for one order only.

Stock is taken once, and one more repeat returns the saved order. The risk is a person who believes the message, changes the
cart and orders again.

Corrected on 2026-12-26 (`a5a250d`), live since the same day. After a refusal the server looks for the saved order once more. The
rules, the tests and the measurements are in the [specification](specs/bug-007-order-replay/spec.md).

- [x] A repeat with the same key and the same body returns the saved order, also when it arrives while the first one is running.
- [x] The same key with another body gets 422, also when the stock is too small.
- [x] A real refusal stays the same, and the key can be used again.
- [x] Merged.
- [x] Released on Railway.

**Known limit, accepted:** when a customer is switched off in the same moment, a repeat can still be refused although the order was
saved. The check of the customer comes before the lock and does not wait for the first request. Stock stays correct, and the next
repeat returns the order. BUG-010 keeps the key after such a refusal, so the web app recovers from it. Closing it needs a separate table for the keys, so a change of the database. Not planned.

**Question B1** (a warning in the web app) was answered with yes on 2026-12-26, see BUG-010.

### BUG-008: Profit includes the collected tax — Done

Gross profit is net sales (after discount, without tax) minus the cost at the time of the sale. The owner approved the rule on
2026-12-25. The rule, the examples, the limits and the tests are in the [specification](specs/bug-008-profit-tax/spec.md). Live since 2026-12-25.

- [x] Dashboard, sales report, CSV, products and categories follow the same rule.
- [x] A loss is a negative amount. Pending and cancelled orders do not count.
- [x] A later change of a cost does not change past profits.
- [x] The sales report and its CSV show net sales and tax, so each row explains its profit.

**Later, needs a change of the database:** mark sales whose cost was not known.

### BUG-009: Rows with the same value have no fixed order — Not started

Found on 2026-12-26 while comparing two versions. Older than both. Two products with the same stock in the low-stock report, or two stock
movements of the same second, can change places between two requests. No amount is wrong, but a row can appear twice or be missing
when somebody turns the page.

AC: every list that is shown in pages has a last, unique sort rule.

### BUG-010: A changed cart after a lost answer becomes a second order without a warning — Done

Question B1 of BUG-007. The server saved the order, the answer got lost, and the person changes the cart or reloads the page. The
next Place Order was a second order, and nobody said so.

Live since 2026-12-27. Only the web app changed. The rules, the limits and the tests are in the
[specification](specs/bug-010-cart-recovery-warning/spec.md).

- [x] The page says that the last order may have been saved, and links to Orders.
- [x] The same cart is sent again with its original key, also after a reload.
- [x] A changed cart is sent only after a confirmation.
- [x] Nothing is kept after a sign-out, and nothing is shown to another user.
- [x] When the repeat finds out that the session has expired, the message says that the order may have been saved.
- [x] Merged and published.

### DATA-001: MySQL 9.6 and later do not check the creator of an order without a key — Done, live since 27 December 2026 (pull request 62)

Found on 2026-12-27 while testing the tables of Feature 001. The live database could save an order without a key for an unknown user.
MySQL 8.0 refuses it. **No wrong data today**, and the application cannot cause it, because it takes the user from the sign-in.

An additional index, as first proposed here, does **not** help. The cause, the versions, the tested correction and the alternatives are in
the [specification](specs/data-001-order-creator-key/spec.md). It changes the database, so it needs its own approval. It is not part of Phase 7.

AC: the wrong rows of the specification are refused on MySQL 8.0 and 9.7, repeated orders work as before, and nothing else changes.

### BUG-011: Sample stock movements of today are not in order of time — Not started

The sample data for the demo writes the movements of today's orders in the order of creation, not of time. So "before" and "after" of a sample product can jump. Only sample data: real movements are written at the moment they happen. **Done when:** for every sample product, each "before" is the "after" of the movement before it.

### OPS-001: Railway shows every line of the log as "info" — Not started

Found on 2026-12-27. The server writes the level inside a group (`log.level`), and Railway does not read it there. So a search for warnings
or errors by level finds nothing, also when there are some. Until this is changed, search for the text or read the whole log.

AC: a warning and an error of the server are found with the level filter of Railway.

### OPS-002: Nobody can sign in at the second Vercel address — Done, live since 28 December 2026 (pull request 57)

Found on 2026-12-27. Two Vercel projects publish `main`. The server allows only the address of the first one (`CORS_ALLOWED_ORIGINS`), so the second one shows the sign-in page, but every request is refused. **Decision of the owner, 2026-12-28:** redirect the second address to the main website. The rule is in `frontend/vercel.json` of pull request 57. It is temporary (307), so it can be taken back, and only the main project needs the proxy secret. **Done when:** 57 is live, the second address and its `/orders` open the same page of the main website, and the main address does not redirect.

### UI-002: The redesign needs the correction of the selection fields — Done, live since 28 December 2026 (pull request 72)

Pull requests 64 to 72 were built on the version of `SearchSelect` that puts the old name back over the typed text. The correction is in `main` since pull request 60 (commit `4424e25`). **Done when:** `main` is merged into the redesign, `useMemo` for the current value **and** the new properties are both there, the four tests "keeps what is typed while the list arrives" pass, and the search is tried in a browser with more than 100 customers. **Before step D.** Done on 2026-12-28: tried with 130 customers, suppliers and categories on seven lists and in the basket, in Chrome, Firefox and WebKit.

### UI-003: Some buttons have another name than their visible text — Not started

Found with axe on 2026-12-28 (rule `label-content-name-mismatch`, WCAG 2.5.3): notifications, account, search and the products of New Order. Screen readers are fine. A person who controls the page by voice may have to say another name. The notifications button is the same in the design before. **Done when:** the name of each of these buttons contains its visible text, and the rule finds nothing.

### UI-004: Nobody has tried a screen reader — Not started

The [specification](specs/ui-001-console-redesign/spec.md) of the redesign asks for one screen reader by hand. axe found nothing else on 78 states, but a tool does not hear what a person hears. **Done when:** a person has signed in, found a product, filled the basket and read a report with VoiceOver on an iPhone or NVDA on Windows, and what they found is written here.

### DEPS-002: Update the Java libraries with known findings — Done

Tomcat, Jackson, Commons Lang and the Log4j API, on 2026-12-24. The versions, the checks and the rollback are in the
[specification](specs/deps-002-java-patches/spec.md).

### DEPS-003: Spring Boot 4 — Done

Spring Boot 3.5.16 to 4.2.1, because free support for 3.5 ended on 30 June 2026. Live since 2026-12-26.
The changes, the comparison with the old version and the rollback are in the [specification](specs/deps-003-spring-boot-4/spec.md).

- [x] Same answers of the API, same numbers in the reports, no change of the database.
- [x] The four version properties of DEPS-002 are deleted.
- [x] Merged and released.

### DEPS-004: Automatic checks for Java libraries — Not started

Turn on Dependabot alerts (owner), then consider OSV-Scanner in CI.

### DEPS-006: MySQL for development and CI — Not started

This computer and CI use MySQL 8.0, the live server uses 9.7. Oracle no longer supports 8.0, and the release notes of the driver in
Spring Boot 4.2 name 8.4 as the oldest version. All tests pass with 8.0 today. The data in the local volume must be moved, not deleted.

### DEPS-005: ESLint 10 — Not started

ESLint 9 is no longer supported. Developer tool only.

### SEC-001: Role rules for amounts — Done

One place on the server decides which role receives which amounts, and the web app shows matching columns. Loaded data is
dropped when a role changes. Live since 2026-12-25.

- [x] Purchase amounts (cost price, unit cost, line total and total of a purchase order) are for administrators and the demo.
- [x] Employees get these fields empty, and cannot sort products by cost.

## Sprint 2 (2026-12-20)

### US-201: One-click recruiter demo — Done

*As a recruiter, I want to open the live app without asking for a password, so that I can judge the project in a minute.*

- [x] A **Try the demo** button on the sign-in page signs in without typing anything.
- [x] The button shows only when the server has `DEMO_ENABLED=true`.
- [x] No demo password is committed or shipped in the frontend bundle.

### US-202: Demo account cannot change data — Done

*As the project owner, I want the demo account to be read-only, so that visitors cannot delete or edit the data the next visitor sees.*

- [x] The demo account sees everything an admin sees (dashboard profit, reports, all orders, users).
- [x] Every write request from the demo account gets `403 Forbidden` from the backend.
- [x] Write buttons are hidden in the UI, and a banner says the demo is read-only.
- [x] Real staff email addresses (users, "created by" fields) are masked for the demo account.

### US-203: README shows how to try the app — Done

*As a recruiter reading GitHub, I want the README to link the live app and show what I will see, so that I know it is worth clicking.*

- [x] Live link, steps for **Try the demo**, and screenshots.

## Later (Sprint 2 follow-ups)

- **US-204:** Reset the demo data on a schedule so the dashboard always shows recent sales (sample orders age out of "today" and "this month").
- **US-205:** Show demo visitors a short guided tour of the main screens.
- **US-206:** Restore Railway auto-deploy by reconnecting the Railway GitHub app (owner action).
