# UI-001: what the design needs from the server

Checked in the code of `227df0e` on 25 December 2026. The owner agrees in principle with two additions that only read. **Neither is built.** Both need approval with this document.

**Result:** every screen works with the addresses that exist. The two additions make two places complete or cheaper. No change of the database, of a permission or of an existing answer is needed.

## Can the existing addresses do it?

| Need | Existing way | Enough? |
|---|---|---|
| Tab **Stock levels**: all, low, out, in stock | `GET /api/inventory?status=` | **Yes.** Nothing new |
| Tab **Products** and **New order**: filter by stock | `GET /api/products?lowStockOnly=true` finds low and out together. "Out" and "In stock" are not possible. `/api/inventory` has them, but no price | **No** |
| Orders by status, with the numbers in the filter | `GET /api/orders?status=…&size=1` three times, reading `totalElements` | **Yes for a small shop.** Exact, but three more requests, and each reads all orders |
| Comparison with the period before | `GET /api/reports/sales` for twice the period in one request, split in the browser. Up to 366 days, so 12 months need two requests | **Yes** |
| Search for everything | `search` on products, orders and customers | **Yes**, three small requests after two letters |
| Shortages for each supplier | `GET /api/reports/low-stock` has the supplier's name | **Yes** |
| Movements | Only for one product: `/api/inventory/{id}/movements` | **Yes**, the tab asks for a product first |

## API-1: filter products by stock

`GET /api/products?status=IN_STOCK|LOW|OUT_OF_STOCK`

| Topic | Contract |
|---|---|
| Parameter | `status`, optional. Same values as `/api/inventory`. Works together with `search`, `categoryId`, `supplierId`, `active`, sorting and pages |
| Meaning | `OUT_OF_STOCK`: 0. `LOW`: above 0, up to the reorder level. `IN_STOCK`: above it |
| Together with `lowStockOnly` | Both conditions apply. `lowStockOnly` stays as it is |
| Answer | Unchanged. `totalElements` counts all matching products, not only the page |
| Unknown value | 400 in the usual form, as everywhere |
| Roles | Unchanged: administrator, employee, demo |
| Old web app | Works. It does not send the parameter |
| Likely files | `ProductController`, `ProductService`, `ProductRepository.searchProducts` (list and count) |

**Cost.** Measured with 50,000 products, list and count together: 35 ms without the filter, 11 ms for `LOW` (2,917 found), 2 ms for `OUT_OF_STOCK`. The index `idx_products_active_qty_reorder` exists.

**Tests**

1. Each value, at the borders 0, 1, reorder level, reorder level + 1. Also a reorder level of 0.
2. The three numbers together are the number without the filter.
3. With search, category, `active=false` and a second page. `totalElements` is correct on each page.
4. A wrong value gets 400. Without a token 401. Demo may read.
5. Without the parameter, the answer is the same as before.

## API-2: number of orders by status

`GET /api/orders/status-counts?customerId=&dateFrom=&dateTo=&search=`

```json
{ "total": 62, "PENDING": 2, "COMPLETED": 58, "CANCELLED": 2 }
```

| Topic | Contract |
|---|---|
| Parameters | The same as `/api/orders`, without `status`, page and sorting |
| Answer | Always all states, also with 0. `total` is their sum |
| Accuracy | Counts **all** matching orders, never one page |
| Roles | As the list: administrator and demo all orders, employee **only own ones**. The rule must come from the same method as in the list |
| Dates | Business days, as in the list |
| Path | Before `/{id}` in the controller, so "status-counts" is not read as a number |
| Storage | None. No cache, so the number is never old |
| Likely files | `OrderController`, `OrderService`, `OrderRepository`, one new answer class |

### Measured before deciding

A temporary MySQL 8.0 in memory with 200,000 orders and 5,000 customers. Middle of 7 runs. Only the counting was measured. Today's way also loads one order for each of the three requests, which is not included.

| Filter | Today, three requests | One grouped query with all joins | One grouped query without needless joins |
|---|---|---|---|
| None | 340 ms | 262 ms | **40 ms** |
| 30 days (8,641 orders) | 18 ms | 21 ms | **11 ms** |
| One employee | 328 ms | 217 ms | **73 ms** |
| Search for a word | 425 ms | 294 ms | Not possible, it needs the customer's name |

**What this shows**

- Copying the list's query and grouping it gains little, and for 30 days nothing. The gain comes from leaving out the joins to customer and person when no search needs them. This is a requirement for the build.
- An index `(status, created_at)` exists. No new one is needed.
- With 180 orders, as in the sample data, nobody can notice a difference in time. There the gain is one request instead of three, and three numbers from the same moment.

**Tests**

1. The numbers are the same as `totalElements` of the list for each state, for each filter alone and all together.
2. More orders than one page, so a number taken from a page would be wrong.
3. An employee never sees numbers of others. The demo sees all.
4. No order: all zeros. 401 without a token.
5. A day at the border of the business time zone, see [BUG-001](../bug-001-business-day/spec.md).
6. One request runs one counting query.

## If the additions are not approved

| Without | The design then |
|---|---|
| API-1 | The filter on Products and New order has two choices: all, and "needs stock". Stock levels keeps all four |
| API-2 | The dashboard sends three requests. The numbers next to the filter on Orders are left out |

## Requests of each page

Nothing is asked on a timer. A page asks when it opens, when a filter changes, and after a change.

| Page | Today, counted | New design |
|---|---|---|
| Dashboard | 5: summary, sales, top products, categories, shortages | 6: summary, sales for both periods, shortages, recent orders, top products, numbers by status. 8 without API-2 |
| New order | 3: products, 100 customers, categories | 2: products, categories. Customers only when somebody types |
| Products | 3: products, categories, 100 suppliers | 2: products, categories |
| Stock levels | 2 | 2 |
| Orders | 2: orders, 100 customers | 2: orders, numbers by status. Customers only when somebody types |
| Side panel | A page of its own | 1 or 2 for the opened entry |

Three more are sent once after signing in, today and later: the person, the number of unread notifications, and for administrators and the demo whether sample data is loaded.

Categories are kept for five minutes, so moving between pages does not ask again.

## Rules that must stay

`Idempotency-Key` for orders, the version check, the row locks, the refusal of every write for the demo in `SecurityConfig`, masked staff e-mails for the demo, own orders only for employees, and the limits of [BUG-004](../bug-004-limits/spec.md).

## Found on the way, not a part of UI-001

**Profit includes the collected tax.** The dashboard and the sales report calculate profit as sales with tax minus cost. Top products and categories use amounts before tax. So the two do not add up. The design shows the numbers as the server sends them and writes "tax included" or "before tax" next to them. Whether profit should be before tax is a business decision, and a separate small correction. It is in the [backlog](../../BACKLOG.md).
