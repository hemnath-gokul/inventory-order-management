# DSA roadmap

What to do with the findings of the [audit](DSA_AUDIT.md). DSA-01 to DSA-03 are built and wait as draft pull requests, see the [results](#results). Everything else is planning and needs its own approval. This work is separate from the redesign [UI-001](../../specs/ui-001-console-redesign/spec.md).

**Rules**

1. Measure first, change one thing, measure again with the same data.
2. No item may weaken the row locks, the version check or the stock ledger.
3. No promise without a number. "Expected" below means calculated from the way it works, not measured.
4. No clever structure when the database already has a tested one.

## Order

The owner's priorities of 25 December 2026.

| Rank | ID | Change | Now or later | Effort | Database change |
|---|---|---|---|---|---|
| 1 | [DSA-01](#dsa-01) | Selection lists beyond 100 entries | **Now.** A wrong result, not only slow | Small | No |
| 2 | [DSA-02](#dsa-02) | Order list reads only its page | More than about 50,000 orders | Small | No |
| 3 | [DSA-03](#dsa-03) | Order lines written together | Orders with more than 100 lines | Medium | No |
| 4 | [DSA-04](#dsa-04) | A highest number of lines | As protection, after a business decision | Small | No |
| 5 | [DSA-05](#dsa-05) | Fewer requests to refresh the cart | Carts with more than 10 hidden products | Small | No |
| 6 | [DSA-09](#dsa-09) | N+1: the only two places | Rarely matters | Small | No |
| 7 | [DSA-06](#dsa-06) | Yearly reports from daily totals | A report takes longer than 3 s | Large | Yes |
| Later | [DSA-07, DSA-08](#later-dsa-07-and-dsa-08) | Full-text search, keyset pages | See below | Medium | 07: yes |
| Done | BUG-004 | Name a refused line without searching for each line | | | O(n²) to O(n) |

Only DSA-01 helps a shop of today's size. DSA-02 is small and safe, so it may go with it. The rest waits for its signal.

`n` lines of a request, `P` products, `O` orders, `I` order lines in the period, `k` size of a page.

## Results

Measured on 27 December 2026 on throwaway databases, the median of several runs, the same data before and after.

| ID | Pull request | Before | After |
|---|---|---|---|
| DSA-01 | [60](https://github.com/hemnath-gokul/inventory-order-management/pull/60) | Entry 101 cannot be chosen. New order asks 3 times when it opens | Every entry can be found. It asks once |
| DSA-02, 200,000 orders | [61](https://github.com/hemnath-gokul/inventory-order-management/pull/61) | Newest page 641 ms, page 501 683 ms, one status 426 ms, an employee 288 ms, search by customer 513 ms | 34, 107, 84, 62 and 109 ms |
| DSA-02, the price | | Search by order number 306 ms, one customer 11 ms | **436** and 14 ms, slower |
| DSA-03, checkout | [63](https://github.com/hemnath-gokul/inventory-order-management/pull/63) | 1 line 44 ms, 10 lines 124 ms, 100 lines 930 ms, 200 lines 3.0 s | 36, 99, 733 ms and 1.4 s |
| DSA-03, cancelling 200 lines | | 2.1 s | 1.0 s |

DSA-04 needs the owner's decision. DSA-05 to DSA-09 wait for their signal: a shop of this size gains nothing from them.

## DSA-01

**Selection lists stop at 100 entries**

| | |
|---|---|
| Today | Customers, suppliers, categories and products of a purchase order are loaded with `size: 100` and searched in the browser |
| Time and memory | O(100) on each side. But entry 101 cannot be chosen |
| Bottleneck | Not speed. The result is wrong |
| Change | `SearchSelect`: two letters, a pause of 300 ms, ten answers from the server. The addresses with `search` exist |
| Expected | O(P) in the database for each search, as in every list. O(10) in the browser |
| Measured | Search in 50,000 products: 50 ms. New order sends 3 requests today, 2 afterwards |
| Price | A short wait while typing. No list to look through without typing, so the last ten used could be offered later |
| Tests | Entry 101 and 1,000. An older answer never replaces a newer one. Keyboard. No connection. Inactive entries stay hidden. A chosen entry that is not in the answer stays visible |

Categories stay a normal list. A shop has few of them, but the 101st needs the same search.

## DSA-02

**The order list reads every order to show 20**

| | |
|---|---|
| Today | Orders are joined with customer and person, sorted, then cut to one page |
| Time and memory | O(O log O) time, O(O) for sorting in the database |
| Bottleneck | 200,346 rows read for 20 orders. MySQL does not use the index on the date because of the join |
| Change | Two steps: find the 20 ids by the index, then load their details |
| Expected | O(k) without a filter on the name. With a search for a customer it stays O(O) |
| Measured | Today 24 ms with 180 orders, **429 ms with 200,000**. The simple query on the index reads 20 rows. The change itself was not measured |
| Price | Two queries instead of one, and a stable order (date, then id) must be kept in both |
| Tests | Same orders in the same order as before, for each filter and sorting. Two orders in the same second. Employee sees own only. The number of rows read |

The count for the page numbers stays O(O). The numbers by status of the redesign are described as [API-2](../../specs/ui-001-console-redesign/api-requirements.md#api-2-number-of-orders-by-status), with a measurement of their own: leaving out needless joins gives 40 ms instead of 340 ms for 200,000 orders. The same idea helps the count of this list.

## DSA-03

**Each order line is written alone**

| | |
|---|---|
| Today | For each line: read the product and the person, write the product at once, write the movement. About 5 queries |
| Time and memory | About O(n²) time, O(n) memory. Queries O(n) |
| Bottleneck | Probably Hibernate, which compares all loaded rows at each write. Not yet confirmed with a profiler |
| Change | Load the person once, change all products, write them together |
| Expected | O(n) time and far fewer round trips |
| Measured | Today: 1 line 31 ms, 10 lines 73 ms, 100 lines 0.7 s with 512 queries, 800 lines 13.4 s with 4,012 queries. Receipts are the same |
| Price | The most delicate code of the project. A version conflict is noticed later than today |
| Tests | All tests for simultaneous orders, unchanged. New: movements before and after for each line, one open notice for each product, a failure in the last line leaves nothing behind, the number of queries |

It must keep: the locks in product order, one movement for each line with the stock before and after, at most one open low-stock notice for each product, and all or nothing.

The Spring Boot 4 trial showed that the order of these writes matters: it uncovered a race on the notices. So do it **after** that upgrade, not before, and confirm the bottleneck with a profiler first.

## DSA-04

**No highest number of lines**

| | |
|---|---|
| Today | A request may have any number of lines, only limited by its size |
| Time and memory | As DSA-03, while the products stay locked |
| Bottleneck | One order with 800 lines keeps its products locked for 13 s. Others wait |
| Change | Refuse more than a fixed number with a clear message |
| Expected | A known longest time. With 200 lines about 1.7 s today, measured |
| Price | A business limit. A wholesaler may need more |
| Tests | The limit, one above it, the message names the limit, the same rule for purchase orders and receipts |

**Needs the owner's decision.** 200 is only a proposal.

## DSA-05

**Refreshing the cart after a refused order**

| | |
|---|---|
| Today | One page, and one request for each product that is not on it, five at a time |
| Time | O(h) requests, `h` hidden products. Work in the browser O(cart) with a `Map` |
| Bottleneck | The number of round trips. It happens only after a refusal |
| Change | `GET /api/products?ids=1,2,3`, at most 100 |
| Expected | One request for all, O(h log P) in the database |
| Measured | 14 products, 12 hidden: 13 requests today, 2 with the change (counted, not timed) |
| Price | One more parameter to keep and to test. An address with 100 numbers is long but allowed |
| Tests | Unknown, repeated and inactive ids, more than 100, the tests of BUG-006 unchanged |

## DSA-09

**N+1 queries**

"N+1" means one query for a list, and then one more for each row.

| | |
|---|---|
| Today | **No list has this problem.** Each uses a fixed number of queries for 1 and for 100 rows. Two other places work product by product: order lines (DSA-03), and rebuilding missing low-stock notices at the start and at 02:00 |
| Time | O(m) queries, `m` missing notices. Usually `m` is 0, and then it is one query |
| Change | One query that finds the open notices of all products |
| Expected | O(1) queries |
| Measured | Queries of the lists were counted. The rebuilding was read in the code, not timed |
| Price | Nearly none, and nearly no gain |
| Tests | A test that counts the queries of each list for 1 and 100 rows, so the problem cannot come back. Two starts at the same time create one notice |

The counting test is worth more than the change. It can come with DSA-02.

## DSA-06

**Large reports**

| | |
|---|---|
| Today | Every completed order line of the period is read, joined and added up |
| Time and memory | O(I + P log P) time, small answer |
| Bottleneck | Reading the lines |
| Change | A table with totals for each day and product, written with each completed order |
| Expected | O(days × products sold) |
| Measured | 570,000 lines: top products 6.5 s, categories 3.1 s. With the sample data not noticeable |
| Price | A database change, a second place with the same truth, and it must be corrected when an order is cancelled. A new day border would need a new calculation |
| Tests | Totals and direct calculation are the same, also after cancelling, at midnight of the business time zone and after rebuilding |

A smaller first step, without a new table: show the last 30 days first, and calculate a year only when asked. The redesign does this.

The stock value export builds everything in memory: 0.9 s and 4 MB for 50,000 products. Writing it row by row would need O(1) memory. It can wait.

## Later: DSA-07 and DSA-08

| | DSA-07, full-text search | DSA-08, keyset pages |
|---|---|---|
| Today | `LIKE '%text%'`, O(P) | `OFFSET`, O(offset + k) |
| Measured | 50 ms for 50,000 products | Last page of 200,000 orders: 532 ms |
| Change | Full-text index | "Continue after this order" |
| Expected | O(matches) | O(k) |
| Price | A database change, and words are cut differently than today | No page numbers |
| Signal | More than about 200,000 products | People really use late pages |
| Tests | Same results for codes and parts of words | No order twice or missing while new ones arrive |

## Not planned

| Idea | Why not |
|---|---|
| A cache for products | The first page takes 11 ms. A cache could show old stock |
| Own trees, heaps or graphs | The database and Java have tested ones. No feature needs more |
| A map instead of the search for the refused line | The search runs once at most and needs no memory |

## How to measure

A temporary database with 50,000 products, 200,000 orders and 600,000 lines, never the live one. The middle of at least five runs, and the number of queries next to the time. The figures come from one laptop with one person: they show how the time grows, not how fast the live server is.
