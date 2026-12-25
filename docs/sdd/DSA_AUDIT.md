# Data structures and algorithms in StockLedger

Audit of 25 December 2026 on `main` at `227df0e`. No code was changed for it. What to do about the findings is in the [DSA roadmap](DSA_ROADMAP.md).

**Result:** the data structures in the code fit their jobs. The largest costs are not in Java loops but in the work with the database, and they only show with far more data than the shop has today.

## How it was checked

Every loop, stream, map, set and sort in the server and the web app was read, and every database query with its indexes. Then an isolated copy with 500 MB of memory was measured, once with the sample data (about 40 products and 180 orders) and once with 50,000 products, 200,000 orders and 600,000 order lines. Nothing was sent to the live server.

## Complexity

`n` is the number of lines in one request, `P` products, `O` orders in the chosen period, `I` their lines, `k` the size of a page (100 at most).

### Orders and stock

| Step | Structure or method | Time | Memory | Judgment |
|---|---|---|---|---|
| Find a product that was sent twice | `HashSet` | O(n) | O(n) | Right choice |
| Sort lines by product id before locking | Merge sort (TimSort) | O(n log n) | O(n) | Needed. One fixed lock order prevents deadlocks |
| Find the locked product for a line | `HashMap` | O(1) each | O(n) | Right choice |
| Lock the products | Primary key (B-tree) | O(n log P) | O(n) | One query for all |
| Collect every shortage before refusing | List | O(n) | O(n) | Right choice, the message is complete |
| Name the refused line | Search, only when refused | O(n), once | O(1) | Corrected in BUG-004. It was O(n²) |
| Write each stock change | One flush for each line | **Grows faster than n**, see finding 1 | O(n) | Largest cost of a long order |
| Recognize a repeated order | SHA-256 of the sorted lines, unique index | O(n log n) | O(n) | Right choice |
| Prevent a lost update | Version number | O(1) | O(1) | Right choice |

### Lists, search and reports

| Step | Structure or method | Time | Judgment |
|---|---|---|---|
| First page of products | Index on the name | O(log P + k) | Good |
| Next pages | `OFFSET` | O(offset + k) | Fine for people, see finding 3 |
| Search for a part of a name | `LIKE '%text%'` | O(P) | Reads every product, see finding 4 |
| Order list | Joins, then sorts | **O(O log O)** | Should be O(k), see finding 2 |
| Count for the page numbers | `COUNT(*)` | O(rows) | Accepted price of page numbers |
| Sales by day | Index `(status, created_at)`, grouping | O(O + I) | Good. 366 days at most |
| Top products, categories | Join, grouping, sort | O(I + P log P) | Slow for a full year, see finding 5 |
| Stock value export | Everything in memory | O(P) time and memory | 0.9 s and 4 MB for 50,000 products |
| Reorder suggestions | Index on the supplier | O(products of the supplier) | Good |

Every list uses a fixed number of queries, for 1 row and for 100 rows. No list has a "one more query for each row" problem. Purchase orders load their lines in groups of 50.

### Security and web app

| Step | Structure or method | Time | Judgment |
|---|---|---|---|
| Login limit | One database row for each address and e-mail, fixed time window | O(1) by primary key | Survives restarts, works with several servers |
| Notices | Unique index for one open notice per product | O(log n) | The database guarantees it |
| Cart: is this product in it? | `Map` | O(1) for each card | Right choice |
| Cart: change one line | New list | O(cart) | Right choice. React needs a new list |
| Selected suggestions | `Set` | O(1) | Right choice |
| New limits after a refusal | `Map`, then 5 requests at a time | O(cart) | Limited on purpose (BUG-006) |
| Search while typing | Waits 300 to 350 ms | | Right choice, one request for a word |

## Findings

### 1. A long order writes to the database once for every line

Each line reads the product and the person, writes the product at once, and writes the movement: 5 queries for each line. The queries grow evenly, but the time for each line grows too.

| Lines | Order | For each line | Queries | Purchase order receipt |
|---|---|---|---|---|
| 1 | 31 ms | | 17 | 26 ms |
| 10 | 73 ms | 7.3 ms | 62 | 75 ms |
| 50 | 282 ms | 5.7 ms | 262 | 303 ms |
| 100 | 0.7 s | 7.0 ms | 512 | 0.6 s |
| 200 | 1.7 s | 8.3 ms | 1,012 | 1.5 s |
| 400 | 4.4 s | 10.9 ms | 2,012 | 4.1 s |
| 800 | 13.4 s | 16.8 ms | 4,012 | 12.4 s |

The likely reason: at every write, Hibernate compares all products and lines of the order with their old values. That is n checks, n times, so O(n²). This was not confirmed with a profiler. The rows stay locked for the whole time. An order of a shop has fewer than 20 lines, so this is no problem today. There is no upper limit for the number of lines.

**For comparison:** the search that BUG-004 removed cost about 1 ms for 1,000 lines. It was worth correcting, but this finding is thousands of times larger.

### 2. The order list reads every order to show 20

| | Sample data | 200,000 orders |
|---|---|---|
| Order list, first page | 24 ms | **429 ms** |
| Of that: rows read to find 20 orders | | 200,346 |

An index on the date exists, and MySQL uses it for a simple query (20 rows). With the join to the person who created the order, MySQL chooses another way and sorts everything. Finding the 20 ids first, and then loading their details, would keep it at O(k).

### 3. Later pages cost more

The last page of 200,000 orders took 532 ms, because all earlier rows are skipped one by one. Nobody pages that far, and a search is the better way. "Continue after this order" (keyset pagination) would be O(k), but loses the page numbers.

### 4. Search reads every product

An index is sorted from the first letter, so it cannot help with a part in the middle. 50,000 products took 50 ms. That is good enough. A full-text index is possible later, but needs a database change.

### 5. Reports over a full year are slow with many orders

Top products took 6.5 s and categories 3.1 s for 570,000 lines. The database must read each line. This is only worth work when a shop has that many orders. Then daily totals in their own table are the usual answer.

### 6. Selection lists stop at 100 entries

Customers, suppliers, categories and the products of a new purchase order are loaded with `size: 100`. The 101st customer cannot be chosen in New Order. That is a correctness problem, not a speed problem. It comes before any speed work.

### 7. Two places work product by product

| Place | Today | Better | When it matters |
|---|---|---|---|
| Lines of an order, a cancellation or a receipt | About 5 queries for each line | Load once, write together. See finding 1 | More than 100 lines |
| Rebuilding missing low-stock notices, at each start and at 02:00 | A few queries for each product **without** its notice | One query that finds the open notices of all of them | Rarely. Usually no notice is missing, and then it is one query |

Neither is urgent.

### 8. Requests of the cart after a refused order

`h` is the number of cart products that are not on the page shown.

| | Requests | Example: 14 in the cart, 12 of them hidden |
|---|---|---|
| Before BUG-006 | 1 page. The hidden products kept old limits, which was wrong | 1 |
| Today | 1 page + `h`, five at a time | 13, in three rounds after the page |
| With DSA-05 | 1 page + 1 | 2 |

It happens only after a clear refusal, never while typing. The whole catalogue is never loaded.

## Checked and fine

- No recursion, no endless loop, no nested loop over two growing lists.
- Regular expressions are simple and cannot run very long.
- Money uses `BigDecimal`, sums of stock use `long`.
- CSV text is built with `StringBuilder`, O(length).
- The page size is limited to 100, and only allowed fields can be sorted.

## Limits of this audit

One laptop, one person at a time, invented data. The numbers show how the time grows, not how fast the live server is.
