# StockLedger roadmap

Planned features. Finished sprints and small follow-ups (US-204 to US-206) stay in [BACKLOG.md](../../BACKLOG.md). Only 001 has a full plan.

| ID | Priority | Outcome and first acceptance check | Already in the code | Still missing | Dependency |
|---|---|---|---|---|---|
|001|P0|Renew a session and revoke it on logout. Checkout retries once without duplicate stock movement.|Order idempotency, login throttling, live account checks|Sessions, renewal, logout|None. D1 to D8 are decided|
|002|P0|Record who changed a role, price or stock level. Exclude secrets and restrict audit reads.|Stock: `stock_movements` has user, reason, before and after|Role and price history|None. The stock ledger can be reused as is|
|003|P0|Download a PDF for an eligible order. Verify totals after changing catalog prices.|Price snapshots, print view, "own orders only" for employees|The PDF file|Choose a PDF library. Decide demo access|
|004|P1|Notify once per low-stock threshold crossing. Failed delivery cannot undo a sale.|In-app alert, once per crossing, re-armed on restock|Email or webhook delivery|Local mail sink and retry policy|
|005|P1|Cache catalog reads only if profiling warrants it. Show invalidation after edits.|Nothing on the server|Everything, if needed|Do 011 first to get numbers|
|006|P1|Extend limits to costly endpoints where needed. Preserve login throttling and test 429.|Login only|Reports, exports, public demo login|Client IP check from 001 D1|
|007|P1|Export filtered sales to CSV/XLSX. Match report totals and neutralize spreadsheet formulas.|Sales and valuation CSV with a date filter, business days, formula safety|XLSX|None. BUG-001 and BUG-002 are fixed on this branch|
|008|P1|Measure latency and errors internally without exposing private metrics publicly.|Health and info only, request IDs, structured logs|Metrics|Where metrics are stored|
|009|P2|Transfer stock atomically between warehouses. Preserve total units on failure.|Row locks in product order|Locations. Stock is one number on `products`|Location model and locking plan. Largest change here|
|010|P2|Scan a barcode into POS. Unknown codes leave the cart unchanged.|Unique SKU|Barcode field and scan input|Decide if the SKU is the barcode|
|011|P2|Benchmark a reproducible local workload. Report p95, errors and dataset size.|Sample data loader|Load script|Disposable database|
|012|P2|Split heavy routes. Compare initial JS bytes and verify direct links.|Nothing. One bundle of 1,432.61 kB|Everything|None. Baseline is recorded|

## Suggested order

1. Done on this branch: unreliable tests (P3), business days (P4) and CSV safety (P5).
2. 001. Its decisions are made.
3. 003 for a visible interview demo. Its data is ready.
4. 007, now only XLSX.
5. 002, limited to roles and prices.
6. 012 is independent and can fill any gap.

Move 011 ahead of 005, because 005 needs its numbers.
