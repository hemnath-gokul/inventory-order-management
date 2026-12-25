# DSA roadmap

What to do with the findings of the [audit](DSA_AUDIT.md). Planning only: nothing here is built, and each item needs its own specification and approval.

**Rule:** measure first, change one thing, measure again. No item may weaken the row locks, the version check or the stock ledger.

| ID | Priority | Change | From | To | Effort | Database change |
|---|---|---|---|---|---|---|
| Done | | Name a refused line without searching for each line (BUG-004) | O(n²) | O(n) | | No |
| DSA-01 | P1 | Customers, suppliers, categories and purchase order products can be searched, not only the first 100 | Wrong result after 100 | Any number | Small | No |
| DSA-02 | P2 | Order list: find 20 ids by the date index first, then load the details | O(all orders) | O(page) | Small | No |
| DSA-03 | P2 | Orders and receipts: load the person once, write all lines together | About O(n²) | O(n) | Medium | No |
| DSA-04 | P2 | A highest number of lines for one request | No limit | For example 200 | Small | No, but a business decision |
| DSA-05 | P3 | One address that returns several products by id, for the cart | 1 request for each product | 1 request | Small | No |
| DSA-06 | P3 | Yearly reports from daily totals | O(lines of the year) | O(days × products) | Large | Yes |
| DSA-07 | P3 | Full-text index for the search | O(products) | O(matches) | Medium | Yes |
| DSA-08 | P3 | Keyset pages for orders | O(offset) | O(page) | Medium | No |
| DSA-09 | P3 | Rebuild missing notices with one query for all | O(missing) queries | O(1) queries | Small | No |

## Start when

| ID | Signal |
|---|---|
| DSA-01 | Now. A shop reaches 100 customers quickly |
| DSA-02 | More than about 50,000 orders, or the list takes longer than 300 ms |
| DSA-03 | Orders or receipts with more than 100 lines are really used |
| DSA-04 | Together with DSA-03, or earlier as protection |
| DSA-05 | Carts often have more than 10 products from other pages |
| DSA-06 | A yearly report takes longer than 3 s |
| DSA-07 | More than about 200,000 products |
| DSA-08 | People really use late pages |
| DSA-09 | The start log often reports missing notices |

## DSA-03 needs the most care

Today every line is written at once, so that a changed product is noticed before its movement is recorded. Writing everything together must keep:

1. the locks in product order,
2. one movement for each line, with the stock before and after,
3. at most one open low-stock notice for each product,
4. all or nothing.

The Spring Boot 4 trial showed that the order of these writes matters: it uncovered a race on the notices. So do DSA-03 **after** that upgrade, not before. Existing tests for simultaneous orders must pass unchanged.

## Not planned

| Idea | Why not |
|---|---|
| A cache for products | The first page takes 11 ms. A cache could show old stock |
| Own trees, heaps or graphs | The database and Java have tested ones. No feature needs more |
| A map instead of the search for the refused line | The search runs once at most and needs no memory |
