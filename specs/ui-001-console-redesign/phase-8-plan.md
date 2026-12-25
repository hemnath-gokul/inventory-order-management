# Phase 8: how UI-001 is built

Ten milestones for the [final design](final-design.md). On 25 December 2026 the owner approved the design and this way of working: publish each milestone, dark mode last. **Building is not approved and not started.** It begins after Phase 7, see the [roadmap](../../docs/sdd/ROADMAP.md).

## Rules for all milestones

| Rule | Detail |
|---|---|
| Small steps | Each pull request works alone, passes every check, and can be taken back alone |
| Server first | A merge publishes the web app on Vercel at once. Railway is released by hand. So an addition on the server is **live on Railway before** the web app that uses it is merged |
| Nothing gets lost | The [list of screens](screens.md) is the checklist. Each action of today is found again in the same pull request that changes its page |
| Tests are not weakened | A test changes only when a name or a place changed on purpose. Coverage limits stay |
| Untouched | Row locks, `Idempotency-Key`, version check, sign-in, waiting for the server, masked data, database, Railway settings |
| No timers | No request in the background, so the free server can sleep |

**Every pull request is checked with:** lint, types, unit and component tests, build and size, axe on the changed pages, the widths 320, 390, 768, 1024, 1366 and 1920 px, the keyboard, and by looking at it next to the prototype.

**Rollback, the same for all:** revert the pull request, or choose the earlier version in Vercel. No milestone changes the database, so no data has to be restored. Differences are named below.

## Overview

| | Milestone | Needs | Size | Pull requests |
|---|---|---|---|---|
| 8.1 | Design system and reusable components | Phase 7 live | Large | 4 |
| 8.2 | Application layout and navigation | 8.1 | Medium | 2 |
| 8.3 | Authentication and demo experience | 8.2, Phase 7 | Medium | 2 |
| 8.4 | Dashboard and analytics | 8.2, API-2 or its replacement, BUG-008 live | Medium | 2 |
| 8.5 | Products and inventory | 8.2, API-1 or its replacement | Large | 4 |
| 8.6 | Orders and sales | 8.5 | Large | 3 |
| 8.7 | Customers and purchasing | 8.5 | Medium | 3 |
| 8.8 | Reports, notifications and administration | 8.4, 8.7 | Medium | 3 |
| 8.9 | Responsive design and accessibility verification | 8.3 to 8.8 | Medium | 1 or 2 |
| 8.10 | Dark mode and final visual polish | 8.9 | Medium | 2 |

8.4 can be built before or after 8.5. 8.7 can be built before 8.6. All others follow the numbers.

## 8.1 Design system and reusable components

- **Scope:** all values in one theme, for both looks but with the light one active. Geist from the own site. The parts `Brand`, `StockLevel`, `StatusLabel`, `SearchSelect`, `SidePanel`, `FormDialog`, `FilterBar`, `GuardedButton`, `SkipLink`, and `DataTable` with phone rows. Pages load when they are opened. The first browser tests and a size limit in CI.
- **Files:** `utils/theme.ts`, `index.html`, `main.tsx`, `components/*`, `routes/AppRoutes.tsx`, `eslint.config.js`, new `e2e/`, `.github/workflows/ci.yml`, `package.json` (only for the test tools).
- **Done when:** no color code outside the theme, checked by lint. The first load is smaller than 439 kB. No request goes to Google. Every new part has tests for the keyboard, empty and error. All pages work as before.
- **Tests:** component tests of each part. `StockLevel` at 0, at the mark, one above, and without a reorder level. `SearchSelect` with slow and wrong answers and more than 100 entries. Size before and after.
- **Risks:** the new theme changes every page at once. Answer: first only move the values without changing them (PR 1), then change them (PR 2). A page that fails to load after a new version: show "A new version is ready" with a reload.
- **Pull requests:** 1 move values, lint rule, skip link. 2 new values and font. 3 load on demand, size limit, browser tests. 4 new parts.

## 8.2 Application layout and navigation

- **Scope:** dark side menu in groups, narrow form, top bar, breadcrumbs, search with Ctrl + K, menu of the person, bottom bar and full menu on a phone, page heads.
- **Files:** `layouts/AppLayout.tsx`, `components/PageHeader.tsx`, `NotificationsBell.tsx`, new `SideMenu`, `TopBar`, `BottomBar`, `GlobalSearch`, `routes/AppRoutes.tsx`.
- **Done when:** each role sees exactly the entries of the [table](screens.md#navigation). All old addresses work. The chosen entry is marked for the eye and for screen readers. The menu works with the keyboard, and Escape closes it. Search asks after two letters and a pause, and an older answer never replaces a newer one.
- **Tests:** entries for each role, every old address, keyboard order, focus after closing, search with an employee (own orders only).
- **Risks:** the menu is on every page. Answer: this pull request changes no page content.
- **Pull requests:** 1 menu, top bar, phone. 2 search.

## 8.3 Authentication and demo experience

- **Scope:** sign-in, waiting, "did not start", session ended, access denied. The demo may fill a basket.
- **Files:** `pages/LoginPage.tsx`, `components/ServerStatusNotice.tsx`, `routes/RoleRoute.tsx`, `ProtectedRoute.tsx`, `context/AuthContext.tsx`, `pages/NewOrderPage.tsx` (only the demo rule), `api/serverStatus.ts` (texts only).
- **Done when:** the demo opens by itself after the server is up. No percentage and no invented step. After three minutes there is an end with **Try again**. Five wrong passwords show the waiting time. After signing in, the person is on the page before. Signing out and changing the person clear basket, filters and data.
- **Tests:** all states with a slow, failing and sleeping server. Demo order through the page and directly at the server: both refused. Basket after sign-out. The tests of Phase 7 pass unchanged.
- **Risks:** Phase 7 changes the same files. Answer: start after it is live. Security review of this milestone.
- **Pull requests:** 1 sign-in and waiting. 2 demo basket.

## 8.4 Dashboard and analytics

- **Scope:** four figures, shortages with **Reorder**, sales chart with comparison and table, orders by status, recent orders, top products. Versions for each role. Phone with the shortages first.
- **Files:** `pages/DashboardPage.tsx`, new `components/SalesChart.tsx`, `api/reportsApi.ts`, `api/ordersApi.ts`. For API-2: `OrderController`, `OrderService`, `OrderRepository`, one new answer class.
- **Done when:** at 1366 × 768 the figures, the first five shortages and the chart are visible without scrolling. Days without a sale are 0. A comparison only appears when the earlier period has data. An employee sees no profit, cost or stock value, and the server does not send them. The numbers are the ones of the reports.
- **Tests:** no sale at all, one day, first day of a month, 12 months in two requests, each role, chart with the keyboard, one part fails and the rest stays. API-2 as in [its contract](api-requirements.md#api-2-number-of-orders-by-status).
- **Risks:** more numbers mean more requests. Answer: 6 of its own, listed in the [requirements](api-requirements.md#requests-of-each-page).
- **Rollback:** API-2 may stay on the server, nobody asks for it then.
- **Pull requests:** 1 API-2 with tests, then a Railway release. 2 dashboard.

## 8.5 Products and inventory

- **Scope:** one page with the tabs Products, Stock levels, Categories and Movements. Product details with the stock history. Add, edit, receive, adjust.
- **Files:** `ProductsPage.tsx`, `InventoryPage.tsx`, `CategoriesPage.tsx`, new `MovementsPage.tsx` and `InventoryTabs`, `ReceiveStockDialog.tsx`, their API files. For API-1: `ProductController`, `ProductService`, `ProductRepository`.
- **Done when:** the four addresses work alone, with back and reload. Nine complete rows are visible at 1366 × 768 (today five). Every action keeps its role. The adjustment shows now, after and the reorder level. A change by someone else meanwhile is explained, and the typed number stays.
- **Tests:** filters and sorting in the address, version conflict, limits of BUG-004, cost hidden for employees, unsaved changes, API-1 as in its contract.
- **Risks:** `InventoryPage` is one of the largest files (27 kB). Answer: first split it without a visible change.
- **Pull requests:** 1 API-1 with tests, then a Railway release. 2 tabs and stock levels. 3 products and details. 4 categories and movements.

## 8.6 Orders and sales

- **Scope:** new order on a laptop and a phone, basket, customer, discount, "Order placed", order list, details, cancel, complete, print.
- **Files:** `NewOrderPage.tsx`, `OrdersPage.tsx`, `OrderDetailPage.tsx`, `CustomerFormDialog.tsx`, `api/ordersApi.ts`.
- **Done when:** **Place order** is visible with three products at 1366 × 768. On a phone the total and the button are always visible. Ten products can be ordered with the keyboard alone. A double click creates one order. Everything from BUG-006 works.
- **Tests:** the existing tests for basket, limits and repeated orders pass. New: phone basket, print, back from the details to the same place, a lost connection while saving.
- **Risks:** the most important page, 30 kB in one file. Answer: first separate the calculation from the look without a visible change, with the old tests. Then change the look.
- **Pull requests:** 1 split. 2 new order. 3 list and details.

## 8.7 Customers and purchasing

- **Scope:** customers with their orders, suppliers with shortages, purchase orders, delivery, reorder suggestions.
- **Files:** `CustomersPage.tsx`, `SuppliersPage.tsx`, `PurchaseOrdersPage.tsx`, `PurchaseOrderDetailPage.tsx`, `NewPurchaseOrderPage.tsx`, `ReorderSuggestionsPage.tsx`.
- **Done when:** the 101st customer, supplier and product can be found and chosen. A part of a delivery can be received, never more than ordered. From a shortage to a purchase order takes at most four clicks.
- **Tests:** more than 100 entries, part of a delivery, cancel only when nothing arrived, roles.
- **Risks:** small. If DSA-01 was built before Phase 8, the search field only gets the new look.
- **Pull requests:** 1 customers and suppliers. 2 purchase orders. 3 reorder suggestions.

## 8.8 Reports, notifications and administration

- **Scope:** four reports, CSV where it exists, notifications, users, profile with **Change password**.
- **Files:** `ReportsPage.tsx`, `NotificationsBell.tsx`, `UsersPage.tsx`, new `ProfileDialog.tsx`, `api/authApi.ts`, `api/reportsApi.ts`.
- **Done when:** the report, its table and its CSV show the same numbers. An employee sees only low stock. Nobody can disable or demote themselves. After a new password, the rules of Phase 7 apply to the other sessions.
- **Tests:** each role and report, longest period, empty period, CSV with a filter, wrong old password.
- **Risks:** changing a password is new in the web app. Answer: own pull request with a security review.
- **Pull requests:** 1 reports. 2 notifications and users. 3 profile and password.

## 8.9 Responsive design and accessibility verification

- **Scope:** check everything together and correct what is found. No new function.
- **Files:** corrections only, tests, `docs/sdd/TESTING.md`.
- **Done when:** ten widths from 320 to 1920 px and zoom up to 400% without sideways scrolling, in Chromium, Firefox and WebKit. axe without a finding on each page and state. **By hand:** one screen reader on a laptop, one real Android phone or iPhone, and three people who did not build it do workflows W1, W5 and W7. Open points are written down honestly.
- **Tests:** the whole browser suite in three browsers, pictures compared in Chromium, speed before and after with the same data.
- **Risks:** late surprises. Answer: each milestone was checked already, so this one confirms.
- **Pull requests:** 1 corrections. 2 test report, if it is large.

## 8.10 Dark mode and final visual polish

- **Scope:** switch on the dark values, choice in the profile, system setting first, new pictures in the README.
- **Files:** `utils/theme.ts`, `index.html` (no flash at the start), `ProfileDialog.tsx`, `README.md`, `docs/images`.
- **Done when:** every page and state has enough contrast in both looks. The choice survives a reload. Print stays light. The pictures in the README show the live application.
- **Tests:** axe and pictures in both looks, system setting changes while the page is open.
- **Risks:** a color outside the theme. Answer: the lint rule since 8.1.
- **Rollback:** hide the choice. The light look is untouched.
- **Pull requests:** 1 dark mode. 2 polish and README.

## Tests of the whole phase

| Kind | Tool | When |
|---|---|---|
| Server, unit and with a real MySQL | JUnit, Testcontainers (exist) | Every pull request |
| Web, unit and component | Vitest, Testing Library (exist) | Every pull request |
| Whole workflows W1 to W12 | Playwright (**new**) with a disposable database | Chromium in every pull request, all three browsers in 8.9 and before a release |
| Accessibility | axe with Playwright (**new**), screen reader by hand in 8.9 | Every changed page |
| Pictures | Playwright, Chromium on Linux only | From 8.1, for the main pages |
| Widths and zoom | Playwright | From 8.1 |
| Speed | Build size, time to the first figure, requests of each page | Before 8.1, after 8.4, in 8.9 |

Playwright and axe are tools for tests. They never reach the visitor's browser.

## Performance goals

Measured the same way before and after. A goal that is missed is reported, not hidden.

| | Today | Goal |
|---|---|---|
| Script for the sign-in page, compressed | 439 kB | At most 260 kB. A trial reached 245 kB, see [below](#trial-pages-on-demand) |
| Requests of the dashboard | 5 of its own | At most 6 |
| Requests of New order | 3 | 2 |
| Requests while nobody does anything | 0 | 0 |
| Requests to other sites | Google Fonts | None |
| Memory and settings on Railway | As released | No change |

### Trial: pages on demand

On 25 December 2026, in a throwaway copy of today's web app. Only `AppRoutes.tsx` was changed, so that each page loads when it is opened. The types were checked and the build passed. The tests were not run on it.

| Compressed | Today | Trial |
|---|---|---|
| Sign-in page | 439 kB | **245 kB** |
| Then a list, for example orders, products or users | 0 | 9 to 21 kB |
| Then the dashboard | 0 | 154 kB, nearly all of it for the charts |

So the charts should load **after** the figures and shortages, and not at all for employees, who have none. While a visitor waits for the server, the web app can load the dashboard already, without asking the server for anything.
