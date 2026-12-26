# Bug fix: a repeated order is told "not enough stock" although it was saved

**ID:** BUG-007. **Created:** 2026-12-25, against `227df0e`. **Approved:** 2026-12-26, up to a draft pull request. **Status:** built and tested on a computer, merged as `a5a250d` and live since 2026-12-26. Work list: [tasks.md](tasks.md).

## Problem

The browser sends a key with every order, so that a repeat returns the saved order ([ADR-002](../../ARCHITECTURE_DECISIONS.md)). This works when the first request is finished. It fails when the repeat arrives while the first one is **still running**.

**Example.** 20 bags of rice are in stock. Priya sells 15. The connection breaks, and Priya presses **Place Order** again. The first request is still working on the server.

| Step | First request | Repeat, same key |
|---|---|---|
| 1 | Looks for the key: nothing | |
| 2 | Locks the rice, saves the order, stock 20 → 5 | Looks for the key: nothing, because the first is not finished |
| 3 | Finishes | Waits for the lock |
| 4 | | Gets the lock, sees 5 bags, needs 15: **409 "not enough stock"** |

The order exists, but Priya reads that it was refused. If Priya now lowers the quantity to 5, the web app starts a new order with a new key. **Then two orders exist.**

### Evidence

Measured on 2026-12-25 on an isolated copy, with stock for only one order: 40 pairs of simultaneous requests.

| Answers | Times |
|---|---|
| 201 and a wrong 409 | 37 |
| 201 and 201, the same order | 3 |

Stock was taken once every time, and a third request always returned the saved order. The existing test with ten simultaneous repeats does not find this, because it has enough stock for all of them.

### Cause

`IdempotentOrderService` looks for the saved order again only after a violation of the unique key. The stock check comes earlier in `OrderService.createOrder`, so the repeat is refused before it ever reaches the unique key.

The same can happen with every check after the lock, for example when a product was taken out of sale right after the first order.

## Scope

**In:** the answer to a repeat of `POST /api/orders` with a key.
**Out:** requests without a key, other writes, a change of the database, an automatic repeat in the browser (that is Feature 001).

## Requirements

| ID | Requirement |
|---|---|
| **OR-01** Simultaneous repeats | Any number of requests with the same user, key and content give one order. If one of them was saved, a repeat that waited for its stock gets 201 with that order and `Idempotent-Replayed: true` |
| **OR-02** Lost answer | A repeat after a lost answer returns the saved order, whether the first request is finished or still running, and whatever the stock is now |
| **OR-03** Owner of a key | A key belongs to one user. The same key from another user is a new order of that user, and never shows the order of the first |
| **OR-04** Same content | "The same" is decided by the stored fingerprint, as today. The order of the lines does not matter |
| **OR-05** Other content | The same key with other content gives 422, also when both arrive together and when the stock is too small for the second |
| **OR-06** Real refusals stay | If no order was saved for the key, the first reason is returned unchanged: 409, 400 or 404. The key stays free, and the same order may be tried again later |
| **OR-07** Transactions | The refused transaction ends completely before the saved order is looked up. The lookup runs in a new transaction |
| **OR-08** Stock | One deduction and one movement for each line of the one order. No oversell. Products are still locked in the order of their ids |
| **OR-09** Replay | A replay changes nothing: no order, no movement, no notice. It shows the order as it is now, for example completed (ADR-002) |
| **OR-10** Security | Sign-in, roles and the read-only demo are checked before any lookup, as today. A replay never goes to another user |
| **OR-11** Feature 001 | A repeat after a renewed sign-in counts as the same user, because the key belongs to the user and not to the token |
| **OR-12** Cost | No additional query for an order that succeeds at once. One additional lookup only for a refused order with a key |

## Proposed design

One change in `IdempotentOrderService`, which already runs without its own transaction:

```text
look for the key                  found: return it
create the order                  saved: return it
  unique key violated             look again, return the winner       (exists today)
  refused by a business rule      look again in a NEW transaction     (new)
                                    found, same content:  return it, 201
                                    found, other content: 422
                                    nothing found:        the first refusal
```

"Refused by a business rule" means `InsufficientStockException`, `BadRequestException`, `ConflictException` and `ResourceNotFoundException`. Technical failures (no database, a lock that takes too long) stay as they are. If the second lookup itself fails for a technical reason, the caller gets that failure and not the refusal, because then nobody knows whether the order was saved.

**Why this is enough for the stock case.** The repeat can only see the lower stock after it got the lock. The first request gives the lock back when it is finished. So at the moment of the refusal the first order is saved and can be found.

### A trap to avoid

Looking for the key again **inside** the running transaction would not work. MySQL uses `REPEATABLE READ`: a transaction keeps the picture of the data from its first read, which was before the first order was finished. The order would stay invisible, although its stock change is visible through the lock. Therefore OR-07.

### Alternatives

| Option | Judgment |
|---|---|
| **Look again after a refusal** | Suggested. Small, no database change, no cost for normal orders |
| Look again after the lock with a locking read | Same effect for stock, but locks gaps in the key index. Two new orders could block each other |
| Save the key first in its own table | Closes every gap and works for other requests too. Needs a new table, a cleanup and rules for keys that stay "in work" after a crash. Too much for this bug |
| A named lock in MySQL for each key | Belongs to a connection, not to a transaction. Easy to leave behind in a connection pool |
| A lock in Java | Lost after a restart, wrong with two servers |

### Known limit

A check **before** the lock, such as "this customer is inactive", does not wait for the first request. If a customer is switched off in the same moment, a repeat can still be refused wrongly. The stock stays correct, and the next repeat returns the order. Only the separate table would close this.

## Regression tests

Written first. The ones marked **red** must fail on the code before the correction, called "today" here.

| # | Test | Level | Expected | Today |
|---|---|---|---|---|
| 1 | Two at once, stock for one | MySQL, 20 rounds | 201 and 201, same order, stock taken once | **red** |
| 2 | Ten at once, stock for one | MySQL | One created, nine replayed, one movement | **red** |
| 3 | First is held after its stock change, the repeat waits, then the first finishes | MySQL, fixed order with latches | Replay | **red**, every time |
| 4 | The same as 3, but the first is rolled back and the stock is enough | MySQL | The repeat creates the order | green |
| 5 | The same as 3, but the stock was too small for both | MySQL | Both 409, no order | green |
| 6 | Same key, other content, shared product, stock for one | MySQL | 201 and 422 | **red** (409) |
| 7 | Same key, other products, at once | MySQL | 201 and 422, only one stock changed | green |
| 8 | Same key, two users, stock for both | MySQL | Two orders, each user sees only their own | green |
| 9 | Same key, two users, stock for one | MySQL | 201 and 409, the 409 shows nothing of the first order | green |
| 10 | Product taken out of sale after the first order, then a repeat that had already passed the first lookup | Service, with a mock | Replay | **red** |
| 11 | Order cancelled in between | MySQL | Replay shows CANCELLED, no second deduction | green |
| 12 | Refused, stock received, same key again | MySQL | 201, a new order | green |
| 13 | Lock takes too long, or the database is gone | Service, with a mock | As today, no lookup | green |
| 14 | An order that succeeds at once | Service, counts calls | One lookup, not two | green |
| 15 | Two products in opposite order, two keys, many rounds | MySQL | No deadlock, no oversell | green |
| 16 | Expired token (401), then the same key with a new token of the same user | HTTP | One order | green |
| 17 | Demo and signed-out users with a known key | HTTP | 403 and 401, nothing shown | green |
| 18 | Replay answer: status, header, body | HTTP | 201, `Idempotent-Replayed: true`, same id | **red** for the simultaneous case |
| 19 | The web app gets the replay after a lost answer | Vitest | Opens the order, empties the attempt | green |

Tests 1 and 2 depend on timing, so test 3 with its fixed order is the one that proves the fix. All tests run in UTC and in Asia/Kolkata. The coverage gate stays.

**Manual check:** the 40 pairs again on an isolated copy. Expected: 40 × 201 and 201, never 409.

## Results

Measured on 2026-12-26 with Spring Boot 4.2.1 and MySQL 9.7.4, on an isolated copy, over HTTP. "Before" is `e69a2f0`. The stock was enough for one order only.

| Requests at the same moment | Before | After |
|---|---|---|
| 40 pairs, same key, same content | 40 × 201 and a wrong 409 | 40 × 201 and 201, the same order |
| 10 × ten, same key, same content | 201 once, 409 nine times | 201 ten times, the same order, nine of them marked as a repeat |
| 20 pairs, same key, other content | 201 and 409 | 201 and 422 |
| Stock, movements and orders | Correct | Correct: one of each |

**Cost.** Two runs of 300 requests for each version, on the same computer, one request after the other.

| Request | Queries before | Queries after | Median before | Median after |
|---|---|---|---|---|
| New order | 10 | 10 | 17 to 20 ms | 19 to 20 ms |
| Repeat after the first is finished | 5 | 5 | 9 to 11 ms | 9 ms |
| Refused, with a key | 8 | 11 | 10 to 12 ms | 15 ms |
| Refused, without a key | 5 | 5 | 8 to 9 ms | 7 to 8 ms |

Both versions ran in turn on the same database, so going back needs no change of the data.

### Live results

Released on 2026-12-26 after a fresh backup, which was restored in isolation with 14 of 14 tables the same.

| Check on the live server | Result |
|---|---|
| Requests during the release | 124 of 124 answered |
| Start | No migration, no error. One known warning: Flyway is tested up to MySQL 9.4 |
| Records and reports, as the demo user | 1,459 records and all profit figures the same as before |
| Roles and error answers | 23 of 23 as expected |
| Sleep and wake-up | Asleep about 6 minutes after the last request. First answer after 13.5 s, with the session from before. One measurement |

**Checked only on an isolated copy:** the correction itself, because no orders are created on the live site. The three rows of requests at the same moment gave the same result again with the released version. An employee saw no purchase amount, an administrator saw all of them.

**Not checked:** signing in on the live site as an employee or administrator.

**Where the tests are**

| Tests | Class |
|---|---|
| 1 to 9, 11, 12, 15 to 18 | `OrderReplayIntegrationTest` |
| 10, 13, 14, and a real refusal stays unchanged (OR-06) | `IdempotentOrderServiceTest` |
| 19 | `NewOrderPage.test.tsx` |

One more test shows the trap: a lookup inside an older transaction does not see the saved order. The tests with a fixed order ask MySQL whether the repeat really waits for the lock before the first request may finish.

## Done when

- Every red test is green, and all existing tests pass unchanged.
- The 40 pairs give no wrong refusal.
- ADR-002 names the second lookup, and `BACKLOG.md` is updated.
- No change in the database, the API description or the web app.

## Rollback

Redeploy the version before. Nothing in the database changes.

## Relationship with Feature 001

The renewal in Feature 001 repeats an order once after an expired token. That first attempt was refused with 401 **before** any order was created, so this bug does not affect it directly. But renewals and a sleeping server make repeats more common. Fix this bug first, so that every repeat of an order is reliable before the browser starts repeating by itself.

## Question for the owner

| ID | Question | Suggestion |
|---|---|---|
| B1 | After a lost answer the person may change the cart instead of repeating. That is a new order, and the first one may exist too. Should the web app warn: "Your last order may have been saved. Check Orders first."? | **Decided on 2026-12-26: yes.** Built separately as [BUG-010](../bug-010-cart-recovery-warning/spec.md) |
