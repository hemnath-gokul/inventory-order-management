# Bug fix: numbers and dates that the database cannot hold

**ID:** BUG-004. **Created:** 2026-12-25, against `915b203`. **Status:** done on its branch, waiting for review

## Problem

Every single value in a request was checked, but not what the server calculates from them. The four known cases:

| Request | Before | Now |
|---|---|---|
| Receive 2,147,483,647 pieces when there is stock already | 500 | 400 |
| Adjust stock by +2,147,483,647 | 409 "negative stock", although it adds | 400 |
| Order with a total above 9,999,999,999.99 | 500 | 400 |
| Date filter that becomes the year 10000 in UTC, `9999-12-31T23:59:59-05:00` | 500 | 400 |

The audit for this fix found more of the same kind:

| Request | Before | Now |
|---|---|---|
| A price of `1E+2147483647`. The number of digits overflowed inside the digit check | 500 | 400 |
| Receive a purchase order when the stock has no room | 500 | 400 |
| Cancel an order when the stock has no room for the returned pieces | 500 | 409, the order stays open |
| Reorder suggestion for a reorder level above 1,073,741,823 | Suggested 1 piece | The largest quantity |
| Date filter that falls before the year 0000 in UTC | 200 | 400 |

Nothing wrong was saved in any of them. The database refused, or the transaction was rolled back.

## Where the limits come from

These are limits of the storage, **not business rules**. A lower limit for the shop is a separate decision of the owner.

| Value | Column | Java | Smallest | Largest |
|---|---|---|---|---|
| Stock, before and after a movement | `INT` | `int` | 0 | 2,147,483,647 |
| Quantity received, ordered or adjusted | `INT` | `int` | 1, for a difference also negative | 2,147,483,647 |
| Reorder level | `INT` | `int` | 0 | 2,147,483,647 |
| Unit price, cost price, unit cost, discount | `DECIMAL(12,2)` | `BigDecimal` | 0.00 | 9,999,999,999.99 |
| Line total, subtotal, tax, total of an order | `DECIMAL(12,2)` | `BigDecimal` | 0.00 | 9,999,999,999.99 |
| Total of a purchase order | Not stored | `BigDecimal` | 0.00 | None, see below |
| Dates and times | `DATETIME(6)`, `DATE` | `LocalDateTime`, `LocalDate` | Year 0000 in UTC | Year 9999 in UTC |

## Requirements

- **NL-01** A calculated stock is checked before it is stored. The sum is made with `long`, so it cannot overflow first.
- **NL-02** Line total, subtotal and total of an order are checked with `BigDecimal`. A discount does not hide a subtotal that is too large, because the subtotal is stored too.
- **NL-03** Prices, costs and discounts are compared with the limit itself, not only by counting digits.
- **NL-04** The year of a date is checked after the change to UTC, for every date filter and report.
- **NL-05** The answer is 400 in the usual shape. `fieldErrors` names the field as it was sent, such as `items[0].quantity`, and the limit.
- **NL-06** Real conflicts keep their 409: not enough stock, a changed product, a wrong status. Cancelling is one of them, because the request has no number to correct.
- **NL-07** A refused request changes nothing, also when only the last of several lines does not fit.
- **NL-08** Requests at the same time cannot pass the limit together.
- **NL-09** The largest allowed value still works.
- **NL-10** The forms name the same limits before sending.
- **NL-11** No new business limit, no database change.

## Error contract

```json
{
  "status": 400,
  "message": "Validation failed",
  "path": "/api/orders",
  "fieldErrors": { "items[0].quantity": "Line total of product 'RICE-5' must not be more than 9999999999.99" }
}
```

This is the shape that wrong fields always had. A whole number with too many digits cannot be read at all, so it keeps the message of [BUG-003](../bug-003-http-errors/spec.md). It now also names the range: "Use a whole number from -2147483648 to 2147483647."

## Design

| Part | Change |
|---|---|
| `StorageLimits` (new) | The two limits and the two checks, in one place |
| `BadRequestException` | Can name the field. `GlobalExceptionHandler` then answers with `fieldErrors` |
| `InventoryService` | Sums with `long`, for receiving and adjusting |
| `OrderService`, `PurchaseOrderService` | Check the totals and the new stock |
| `BusinessClock` | One place changes a time to UTC and checks its year |
| Four request classes | `@DecimalMax`. Swagger now shows this maximum |
| `PurchaseOrderMapper` | The suggestion is calculated with `long` and stays in the range |
| Product, Inventory and New purchase order forms | The same limits, with a message at the field |

### The total of a purchase order

The earlier plan wanted to refuse one above 9,999,999,999.99. But no column stores this total, and Java calculates it exactly. So a limit would be a business rule, and that needs the owner's approval. The largest possible one, 21,474,836,469,978,525,163.53, is now a test. **For the owner:** the browser rounds amounts above about 90 trillion on the screen. The saved values stay exact.

### Alternatives

| Option | Why not |
|---|---|
| `BIGINT` and wider money columns | A database change for numbers no shop has. The largest stock on the live site is 311 |
| `Math.addExact` | It throws the same error for too much and too little. Too little must stay a 409 |
| Turn database errors into 400 | Would also hide real faults, and says nothing about the field |
| `@Max(2147483647)` on quantities | The type refuses more already, before this check could run |

## Boundary matrix

Each row is tested through the real API on MySQL. "Refused" also means that no order, movement, stock or version changed.

| Value | Smallest | One below | Largest | One above |
|---|---|---|---|---|
| Receive | 1 | 0 refused | 2,147,483,647 | Refused |
| Stock after receiving | 1 | | 2,147,483,646 + 1 | 2,147,483,647 + 1 refused |
| Adjust by a difference | Down to stock 0 | 409 | 5 + 2,147,483,642 | 5 + 2,147,483,643 refused |
| Adjust to a count | 0 | -1 refused | 2,147,483,647 | Refused |
| New product: quantity, reorder level | 0 | -1 refused | 2,147,483,647 | Refused |
| Purchase order quantity | 1 | 0 refused | 2,147,483,647 | Refused |
| Price, cost, unit cost, discount | 0.00 | -0.01 refused | 9,999,999,999.99 | 10,000,000,000.00 refused |
| Their precision | 0.01 | 0.001 refused | | 9,999,999,999.991 refused |
| Line total | | | 2 × 4,999,999,999.99 | 2 × 5,000,000,000.00 refused |
| Sum of two lines | | | 9,999,999,999.99 | 10,000,000,000.00 refused |
| Total with 10 % tax | | | 9,090,909,090.90 + tax = 9,999,999,999.99 | 9,090,909,090.91 refused |
| Date filter, India time | 0000-01-01 05:53:28 | One second less refused | 9999-12-31 23:59:59.999999 | |
| Date filter, -05:00 | | | 9999-12-31 18:59:59 | One second more refused |

Eight people receive 3 pieces each at the same moment, with room for 10: three succeed, five get a 400, and the stock is 9 higher.

## Results

Checked on 25 December 2026, against a disposable database. Nothing was sent to the live website.

| Check | Before | After |
|---|---|---|
| Backend tests, UTC and Asia/Kolkata | 264 passed | 352 passed in UTC. 351 in Asia/Kolkata, before the last test was added |
| The new limit tests on the old server | 39 of 77 failed. A few of them only expected a wrong success code, and were corrected | Passed |
| The new form tests on the old forms | 10 failed | Passed |
| Frontend tests | 215 passed | 226 passed |
| Service lines covered, gate 70 % | 89.93 % | 90.04 % |
| Unexpected server errors while the limits were tried on the production image | 4 | 0 |
| 36 different Postman requests | | The same status codes as before |
| 95 other wrong requests | | The same answers. Only a number that is too large now names the range |
| Swagger description | | Only the 6 new maximum values, no other change |
| Speed: reading, ordering, receiving, median | 12, 17.2, 9.4 ms | 12, 18.3, 10.3 ms, within the normal variation |
| Chromium, Firefox and WebKit: 7 checks each | | Passed. The messages appear at the field or above the cart |
| Stock against its last movement, order totals against their lines | | No difference |

## Not included

- Business limits, such as "no order above 100,000 pieces". Owner decision.
- A limit for the total of a purchase order, see above.

## Rollback

Revert the commits. There is no data or setting to restore. Old and new versions work with the same database and the same web app.

## Checklist

- [x] T1 Audit of every number and date
- [x] T2 Failing tests
- [x] T3 Server
- [x] T4 Forms
- [x] T5 Full verification in UTC and Asia/Kolkata
- [x] T6 Real browser with a disposable database
- [x] T7 Project records
