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
|012|P2|Split heavy routes. Compare initial JS bytes and verify direct links.|Nothing. One bundle of 1,478 kB|Everything|None. Baseline is recorded. Milestone 8.1 of UI-001|
|UI-001|P1|A clearer console, also on a phone. Place an order without scrolling at 1366 × 768.|Shared header, table and states|Everything. The [final design](../../specs/ui-001-console-redesign/final-design.md) is ready|Phase 7, and approval to build, see the [specification](../../specs/ui-001-console-redesign/spec.md)|
|DSA-01 to DSA-09|P1 to P3|Costs that grow with the data. See the [DSA roadmap](DSA_ROADMAP.md).|Audit and measurements|Everything|Each has its own start signal|

## Order of work

Updated on 25 December 2026. A phase starts only after the owner approves it.

**Two kinds of numbers.** An ID such as 001, 007, UI-001, DSA-01, DEPS-003 or BUG-007 names a piece of work and never changes. A phase number only says when it is done. So **Phase 7 is feature 001**, not feature 007, and **Phase 8 is the redesign of the web app, UI-001**. The owner confirmed this on 25 December 2026.

| Step | Content | Why here | Status |
|---|---|---|---|
| Phases 1 to 6 | Baseline, deployment, reliability | | Done and live |
| Maintenance | BUG-004 and BUG-006 | | Merged. The web app is live |
| **1** | Railway release of [pull request 45](https://github.com/hemnath-gokul/inventory-order-management/pull/45), the server part of BUG-004 | Small and tested. Never mix it with a major upgrade | Needs approval |
| **2** | DEPS-003, Spring Boot 4.2 | Free fixes for 3.5 ended. New security code should not be written twice | Trial passed. Needs approval |
| **3** | BUG-007, a repeated order gets a wrong refusal | Phase 7 also repeats orders after a renewal | Needs approval |
| **4** | **Phase 7**, feature 001: sessions and refresh tokens | Decisions D1 to D8 are made. The documents need one correction round first | Not started |
| **5** | Data structures and database, see the [DSA roadmap](DSA_ROADMAP.md) | DSA-01 is a wrong result, and its search field is used again in Phase 8. DSA-02 is small. The others wait for their signal | Not started |
| **6** | **Phase 8**, UI-001: milestones 8.1 to 8.9, with 012 | After Phase 7, because both change the sign-in and the requests of the web app. [Plan](../../specs/ui-001-console-redesign/phase-8-plan.md) | Design ready. Building needs approval |
| **7** | Dark mode, milestone 8.10. It is the last part of Phase 8 | Every page must use the new colors first | Designed |
| **8** | Final check of the live application | All roles, three browsers, phone, waking up, backup, comparison with the numbers from before | Not started |
| **9** | Portfolio and GitHub: README, pictures, short demo guide, architecture, honest numbers | The pictures must show the finished application | Not started |
| Later | 003 PDF invoice, 007 XLSX, 002 audit of roles and prices, BUG-008 profit and tax | 003 is the most visible in a demo. BUG-008 needs a decision first | Not started |
| When the signal comes | DSA-03 to DSA-09, 005, 011 | The shop is far below these sizes | Not started |

The numbers 1 to 9 only show the order. They are no new phases: Phase 7 stays feature 001, and Phase 8 stays UI-001.

**What could move:** DSA-01 needs nothing from steps 1 to 4 and may be built earlier. A larger free choice does not exist, because steps 2 to 4 change the same server code, and steps 4 and 6 the same web code.

**Every step ends with** green checks, a report and the owner's approval. Steps that change the server need a release on Railway by hand, with a backup before it.

Move 011 ahead of 005, because 005 needs its numbers.
