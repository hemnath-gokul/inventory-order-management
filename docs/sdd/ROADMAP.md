# StockLedger roadmap

Planned features. Finished sprints and small follow-ups (US-204 to US-206) stay in [BACKLOG.md](../../BACKLOG.md). Only 001 has a full plan.

| ID | Priority | Outcome and first acceptance check | Already in the code | Still missing | Dependency |
|---|---|---|---|---|---|
|001|P0|Renew a session and revoke it on logout. Checkout retries once without duplicate stock movement.|Order idempotency, login throttling, live account checks|Server part live since 27 December 2026, switched off. Web part live since 28 December, it signs in as before. Missing: checks on a phone, switching on|The owner approves each release step|
|002|P0|Record who changed a role, price or stock level. Exclude secrets and restrict audit reads.|Stock: `stock_movements` has user, reason, before and after|Role and price history|None. The stock ledger can be reused as is|
|003|P0|Download a PDF for an eligible order. Verify totals after changing catalog prices.|Price snapshots, print view, "own orders only" for employees|The PDF file|Choose a PDF library. Decide demo access|
|004|P1|Notify once per low-stock threshold crossing. Failed delivery cannot undo a sale.|In-app alert, once per crossing, re-armed on restock|Email or webhook delivery|Local mail sink and retry policy|
|005|P1|Cache catalog reads only if profiling warrants it. Show invalidation after edits.|Nothing on the server|Everything, if needed|Do 011 first to get numbers|
|006|P1|Extend limits to costly endpoints where needed. Preserve login throttling and test 429.|Login only|Reports, exports, public demo login|Visitor's address from 001, D13|
|007|P1|Export filtered sales to CSV/XLSX. Match report totals and neutralize spreadsheet formulas.|Sales and valuation CSV with a date filter, business days, formula safety|XLSX|None. BUG-001 and BUG-002 are fixed on this branch|
|008|P1|Measure latency and errors internally without exposing private metrics publicly.|Health and info only, request IDs, structured logs|Metrics|Where metrics are stored|
|009|P2|Transfer stock atomically between warehouses. Preserve total units on failure.|Row locks in product order|Locations. Stock is one number on `products`|Location model and locking plan. Largest change here|
|010|P2|Scan a barcode into POS. Unknown codes leave the cart unchanged.|Unique SKU|Barcode field and scan input|Decide if the SKU is the barcode|
|011|P2|Benchmark a reproducible local workload. Report p95, errors and dataset size.|Sample data loader|Load script|Disposable database|
|012|P2|Split heavy routes. Compare initial JS bytes and verify direct links.|Built with milestone 8.1 of UI-001: 242 kB instead of 439 kB at the first visit|Release|UI-001|
|UI-001|P1|A clearer console, also on a phone. Place an order without scrolling at 1366 × 768.|All milestones are built as draft pull requests 64 to 72|Release. A screen reader and a real phone|Phase 7 is below it in the stack. See the [specification](../../specs/ui-001-console-redesign/spec.md)|
|BUG-008|P1|Profit is net sales minus cost, without tax, the same in dashboard, report and CSV.|Tax, discount and cost are stored with each order|Nothing. Live since 25 December 2026|None|
|SEC-001|P1|Purchase amounts are for administrators and the demo, decided in one place on the server.|Everything|Nothing. Live since 25 December 2026|None|
|DSA-01 to DSA-09|P1 to P3|Costs that grow with the data. See the [DSA roadmap](DSA_ROADMAP.md).|DSA-01 to DSA-03 live, [results](DSA_ROADMAP.md#results)|The others wait|Each has its own start signal|

## Order of work

Updated on 27 December 2026. A phase starts only after the owner approves it.

**Two kinds of numbers.** An ID such as 001, 007, UI-001, DSA-01, DEPS-003 or BUG-007 names a piece of work and never changes. A phase number only says when it is done. So **Phase 7 is feature 001**, not feature 007, and **Phase 8 is the redesign of the web app, UI-001**. The owner confirmed this on 25 December 2026.

| Step | Content | Why here, and what it depends on | Status |
|---|---|---|---|
| Phases 1 to 6 | Baseline, deployment, reliability | | Done and live |
| Maintenance | BUG-004 and BUG-006 | | Done. Live since 25 December 2026 |
| **1** | Railway release of [pull request 45](https://github.com/hemnath-gokul/inventory-order-management/pull/45), the server part of BUG-004 | Small and tested. Never mix it with other server changes | **Done**, live on 25 December 2026. Sleep and wake-up of both services checked |
| **2** | Close the planning of UI-001, [pull request 46](https://github.com/hemnath-gokul/inventory-order-management/pull/46) | Only documents. After step 1, so that they describe what is live | **Done**, merged on 25 December 2026 |
| **3** | SEC-001, a correction of role permissions | Small, no change of the database. Before the larger steps, so that it does not wait for them | **Done**, [pull request 47](https://github.com/hemnath-gokul/inventory-order-management/pull/47), live on 25 December 2026 |
| **4** | BUG-008, profit without the collected tax | Small, four queries. The owner approved the rule for profit. After step 3, so that each release has one possible cause for a problem | **Done**, [pull request 48](https://github.com/hemnath-gokul/inventory-order-management/pull/48), live on 25 December 2026 |
| **5** | DEPS-003, Spring Boot 4 | Free fixes for 3.5 ended. After steps 3 and 4, so that the small corrections do not wait for a major upgrade, and before step 7, so that new security code is not written twice | **Done**, [pull request 49](https://github.com/hemnath-gokul/inventory-order-management/pull/49), live on 26 December 2026 |
| **6** | BUG-007, a repeated order gets a wrong refusal | Step 7 makes repeats more common, so they must be reliable first | **Done**, [pull request 50](https://github.com/hemnath-gokul/inventory-order-management/pull/50), live on 26 December 2026. The warning in the web app, [BUG-010](../../specs/bug-010-cart-recovery-warning/spec.md), is live since 27 December 2026 |
| **7** | **Phase 7**, feature 001: sessions and refresh tokens | Needs steps 5 and 6. D1 to D8 are decided. The [final architecture](../../specs/001-refresh-tokens/architecture.md) is written. D9 and D13 are approved | Steps 7.1 and 7.2 are **live, switched off**, since 27 December. Steps 7.3 to 7.5 are live since 28 December, the page does not use the forwarding yet. **Next: step 7.6**, with its own approval |
| **8** | Data structures and database, see the [DSA roadmap](DSA_ROADMAP.md) | DSA-01 is a wrong result, and its search field is used again in Phase 8. DSA-02 is small. The others wait for their signal | **DSA-01, DSA-02, DSA-03 and DATA-001 are live** since 27 December |
| **9** | **Phase 8**, UI-001: milestones 8.1 to 8.10, with 012. Dark mode is the last one | After Phase 7, because both change the sign-in and the requests of the web app. Needs steps 3 and 4, so that the new pages are built on the final rules. [Plan](../../specs/ui-001-console-redesign/phase-8-plan.md) | **Done**, milestones 8.1 to 8.10 are live since 28 December 2026, [pull request 72](https://github.com/hemnath-gokul/inventory-order-management/pull/72). Open: UI-003 and UI-004 in the backlog |
| **10** | Production readiness: final check of the live application | All roles, three browsers, phone, waking up, backup and restore, comparison with the numbers from before | Not started |
| **11** | Portfolio and interview preparation: README, pictures, short demo guide, architecture, honest numbers | The pictures must show the finished application and the corrected profit. Interview notes stay outside the repository | README and pictures are part of milestone 8.10 |
| Later | 003 PDF invoice, 007 XLSX, 002 audit of roles and prices | 003 is the most visible in a demo | Not started |
| When the signal comes | DSA-03 to DSA-09, 005, 011 | The shop is far below these sizes | Not started |

The numbers 1 to 11 only show the order. They are no new phases: Phase 7 stays feature 001, and Phase 8 stays UI-001.

```text
1 -> 2
1 -> 3 -> 4 -> 5 -> 6 -> 7 (Phase 7) -> 8 -> 9 (Phase 8) -> 10 -> 11
```

**What could move:** step 2 blocks nothing. DSA-01 needs nothing from steps 3 to 7 and may be built earlier. Steps 3 and 4 may change places. A larger free choice does not exist, because steps 3 to 7 change the same server code, and steps 7 and 9 the same web code.

**Still waiting for a decision:** a limit for the lines of one order (200 is only a proposal), and the release of Phase 7 and Phase 8.

**Every step ends with** green checks, a report and the owner's approval. Steps that change the server need a release on Railway by hand, with a backup before it.

Move 011 ahead of 005, because 005 needs its numbers.
