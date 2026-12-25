# Bug fix: gross profit includes the collected tax

**ID:** BUG-008. **Created:** 2026-12-25. **Status:** built and tested, not live yet. The rule was approved by the owner on 25 December 2026.

## Problem

The dashboard and the sales report calculated profit as "what the customer paid, with tax" minus cost. The tax is not income of the shop: it is collected and passed on. So profit was too high by exactly the tax, and **a sale with a loss could look like a profit**.

Top products and sales by category used amounts before tax, but also before the discount. So two reports of the same page contradicted each other, and both were wrong.

## The rule

> **Gross profit = sales after discounts - tax, if it is a part of those sales - cost of the goods sold.** The tax is not subtracted twice.

| Word | Rule |
|---|---|
| Which orders | Completed ones only, by the day they were created, in the business time zone. Pending and cancelled orders never count |
| Subtotal | Price at the time of the sale × quantity, for all lines. Stored, always without tax |
| Discount | One amount for the whole order. A discount for a single line does not exist in StockLedger |
| **Net sales** | Subtotal - discount. **No tax was ever added here, so none has to be subtracted** |
| Tax | Stored with each order. Never a part of the profit |
| Revenue in the sales report, "Sales" on the dashboard | What customers paid: net sales + tax. Unchanged |
| Revenue of a product or category | Its lines before discount and tax. Unchanged |
| Cost | Cost stored with the line at the time of the sale × quantity. A later change of the product does not matter |
| **Gross profit** | Net sales - cost. A loss is negative |

Refunds and returns do not exist, and a completed order cannot be cancelled. So there is nothing to take back.

**The approved example:** price 1,000, discount 100, tax 162, paid 1,062, cost 600. Net sales are 900, so the gross profit is **300**. Before the fix it was 462 on the dashboard and 400 in the product list.

## Before and after

Tax is 10%. Invented data, measured through the API of both versions on an isolated copy.

| Order | Paid | Net sales | Cost | **Right profit** | Before: dashboard, sales report | Before: products, categories | After: everywhere |
|---|---:|---:|---:|---:|---:|---:|---:|
| A: 2 × 100, cost 60 | 220.00 | 200.00 | 120.00 | **80.00** | 100.00 | 80.00 | 80.00 |
| B: the same, discount 20 | 198.00 | 180.00 | 120.00 | **60.00** | 78.00 | 80.00 | 60.00 |
| C: 1 × 100, cost 95, discount 10 | 99.00 | 90.00 | 95.00 | **-5.00** | 4.00 | 5.00 | -5.00 |
| D: 1 × 50, cost not known | 55.00 | 50.00 | 0.00 | **50.00**, see limits | 55.00 | 50.00 | 50.00 |
| Together | 572.00 | 520.00 | 335.00 | **185.00** | 237.00 | 215.00 | 185.00 |

Order C is the important one: a loss of 5 was shown as a profit of 4.

## Design

- Net sales are calculated in the two existing queries for orders, and in the two for order lines. No new query, no new join, no index, no migration, no library.
- **One place calculates profit:** `GrossProfit.of(netSales, cost)`. Dashboard, sales report, CSV, products and categories all use it.
- **Products and categories:** the discount belongs to the whole order, so each line bears the part that matches its value: `discount × line total ÷ subtotal`. The parts of one order add up to its discount, so it is never deducted twice.
- **Rounding:** all amounts are exact decimals, never floating point. The sums are rounded once at the end, to the paisa, half up.
- **New fields:** `netSales` and `tax` in the sales report, `netSales` for products and categories. Two CSV columns **at the end**, `Net Sales` and `Tax`. All older fields and columns keep their name and place.
- **Web app:** net sales and tax beside the profit, and one line that explains it. With a server that does not send the new fields yet, the page looks as before.

| Alternative | Why not |
|---|---|
| `total - tax - cost` | The same result today, but wrong as soon as prices could include tax |
| All sales figures without tax | Every number would change, not only the wrong one |
| Product list stays before discount | It would contradict the approved rule |

## Limits

- **Rounding between lists:** each product and each category is rounded once, so their sum may differ from the sales report by at most half a paisa for each row. The sales report is the exact one.
- **Unknown cost:** a product without a cost is sold with cost 0, so its whole net price counts as profit. The stored line cannot tell "free" from "not known". This fix does not put today's cost in its place, because that would invent history. A marker needs a change of the database and so its own approval.
- **Very old orders:** the cost has been stored with the sale since database version 7. Lines from before it would have cost 0. Checked on 2026-12-25 on a copy of the live data: every sold line has a cost.

## Cost of the change

Old and new server on the same database with 50,000 orders and 150,000 lines, a report over one year, median of 25 runs.

| Request | Before | After |
|---|---:|---:|
| Sales report by month | 384 ms | 400 ms |
| Top products | 490 ms | 555 ms |
| Sales by category | 405 ms | 448 ms |

The same rows are read in the same number of queries, with a few more sums, so the cost grows with the orders as before. The profit of all these orders was the same as an independent SQL sum, to the paisa.

## Effect on past periods

Nothing is stored, profit is calculated at every request. After the release all past periods are right at once. **Past profits become lower**, by the tax in the dashboard and sales report, and by the discount in the product lists. Files that were exported before keep the old number.

## Tests

Written first: 9 of 14 server tests and 2 of 3 web tests failed before the change. The others describe what must stay.

| Tests | What they prove |
|---|---|
| `GrossProfitIntegrationTest.oneOrderHasTheSameProfitEverywhere`, 8 examples | The approved example, no discount, no tax, neither, a loss, discount as large as the order, price 0, the largest amount. Each in dashboard, day, week, month, CSV, product and category |
| `aSaleMadeInTheShopFollowsTheRule` | Several products and quantities through the real order. Cost of the product changed afterwards |
| `allReportsAgreeForManyOrders` | 200 mixed orders with uneven discounts and two tax rates, against sums made in the test |
| `onlyCompletedOrdersOfThePeriodCount` | Pending, cancelled, midnight in India, date filter, month |
| `theCsvKeepsItsColumnsAndAddsNetSalesAndTaxAtTheEnd`, `withoutSalesEveryFigureIsZero`, `employeesStillGetNoProfit` | As their names say |
| `ReportsPage.test.tsx`, 3 new | New columns, negative amounts, a server without the new fields |

**Expected values in older tests that described the wrong rule** and were changed on purpose: two profits in `ReportIntegrationTest` (100.00 to 80.00), two rows of the CSV in `BusinessDayIntegrationTest`, and the sample numbers of `ReportServiceTest`.

## Release and rollback

The server first, then the web app, or the web app first: both orders work. Rollback is the version before. Nothing in the database changes.
