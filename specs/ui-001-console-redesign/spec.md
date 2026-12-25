# Feature specification: a clearer console (UI-001)

**Created:** 2026-12-25. **Status:** the direction is approved by the owner on 2026-12-25: Dark Sidebar, with parts of the other two. **Building is not approved, nothing is built.** **Planned for:** Phase 8

| Document | Content |
|---|---|
| [final-design.md](final-design.md) | The look, before and after, checks. With a [prototype](prototype.html) |
| [design-system.md](design-system.md) | Values, parts and rules |
| [screens.md](screens.md) | Every screen, address, role, state and workflow |
| [api-requirements.md](api-requirements.md) | What the server has, and two additions |
| [phase-8-plan.md](phase-8-plan.md) | Milestones 8.1 to 8.10 |
| [audit.md](audit.md), [directions.md](directions.md), [refined.md](refined.md) | How it came to this |

## Goal

A cashier finishes an order without searching for the button. A stock keeper sees first what is missing. Both also on a phone.

## Scope

**In:** layout, navigation, New Order, tables on a phone, dashboard, sign-in and waiting screen, search for everything, colors and type in one place, accessibility gaps. The dark theme, as the last step.
**Out:** new business functions, new roles, any change of the server's rules, a second language, a landing page, settings of the shop.

## User stories

### 1. Sell without searching (P1)

1. **Given** a laptop of 1366 × 768 and a cart with three products, **when** New Order is open, **then** the total and **Place Order** are visible without scrolling.
2. **Given** a phone, **when** a product was added, **then** a bar at the bottom shows the number of items and the total, and opens the cart.
3. **Given** the stock dropped during checkout, **then** everything from BUG-006 still works: the typed quantity stays, and each product shows its new limit.

### 2. Use lists on a phone (P1)

1. **Given** 375 px, **when** a list is open, **then** each row shows its name, its state and its most important number without sideways scrolling.
2. **Given** 375 px, **then** the filters are behind one button, which shows how many are active.
3. **Given** a filtered list, **when** a person opens an entry and goes back, **then** the filters and the page are the same.

### 3. See what needs attention (P2)

1. **Given** products below their reorder level, **when** the dashboard opens on a laptop, **then** they are visible without scrolling, with a way to order them.
2. **Given** a day without a sale, **then** the chart shows 0 for it.

### 4. Choose any customer, supplier or product (P1)

1. **Given** 150 customers, **when** a person types a part of the name, **then** every one of them can be found. This is DSA-01 in the [DSA roadmap](../../docs/sdd/DSA_ROADMAP.md) and may come earlier.

### 5. Understand the wait (P1)

1. **Given** a sleeping server, **when** a visitor presses "Try the demo", **then** the page says what is ready, what is starting and how many seconds have passed, and the demo opens by itself.
2. **Then** no percentage and no invented step is shown.
3. **Given** no answer after three minutes, **then** the page says so and offers **Try again**.

### 6. Look around without an account (P1)

1. **Given** the demo, **when** a visitor fills a basket, **then** tax and total are right, and **Place order** is switched off with the reason.
2. **Given** the demo, **when** anything that changes data is sent to the server without the page, **then** the server refuses it.
3. **When** the visitor signs out or another person signs in, **then** the basket, filters and data are gone.

### 7. Do not lose work (P1)

1. **Given** a form with changes, **when** it is closed or the page is left, **then** a question comes first.
2. **Given** a button that saves, **when** it is pressed twice, **then** the change happens once.
3. **Given** the connection is lost, **then** what was typed stays, and there is a way to try again.

## Requirements

- **UI-01** No function, permission or confirmation gets lost. The demo stays read-only, and its notice stays visible.
- **UI-02** Colors, sizes and spaces come from the theme. No color code in a page.
- **UI-03** WCAG 2.2 AA: contrast, visible focus, a skip link, a name for each table, everything with the keyboard.
- **UI-04** Color is never the only sign. Each state also has a word.
- **UI-05** One date format in tables and reports.
- **UI-06** The first load is smaller than today's 439 kB (compressed). Reports and charts load when they are needed.
- **UI-07** Motion only answers an action, and is off for people who ask their system for less motion.
- **UI-08** `Idempotency-Key`, version check, double-click protection and the waiting for a sleeping server do not change.
- **UI-09** No request runs in the background on a timer. The server must be able to sleep.
- **UI-10** Each figure comes from an answer that exists, or from an addition the owner approved. See [where each figure comes from](final-design.md#dashboard-where-each-figure-comes-from).
- **UI-11** A button that is switched off in the demo stays visible and says why. The server refuses as well.
- **UI-12** All addresses of today keep working.
- **UI-13** Lists are filtered, sorted and cut into pages on the server. The browser holds one page.
- **UI-14** No setting of Railway, no migration and no new library for the visitor.

## Order of work

Ten milestones, 8.1 to 8.10, in the [Phase 8 plan](phase-8-plan.md). They replace the seven steps T1 to T7 of the first draft.

## Done when

- The existing frontend tests pass, changed only where a label or place changed on purpose.
- New tests for the stories, and a check in Chromium, Firefox and WebKit at 375, 768 and 1366 px.
- Ten products can be ordered with the keyboard alone.
- An automatic accessibility check finds no serious problem on any screen, and one screen reader was tried by hand.

## Decisions of the owner

| ID | Question | Answer |
|---|---|---|
| U1 | Which direction? | Stockroom, 2026-12-25 |
| U2 | Laptop or phone first? | Laptop first, the phone fully supported, 2026-12-25 |
| U3 | MUI 6 stays? | Yes, 2026-12-25 |
| U4 | When does the dark theme come? | Prepared from the start, switched on as the last step, 2026-12-25 |
| U5 | Which variant? | B, Dark Sidebar, with parts of A and C, 2026-12-25 |
| U6 | Additions on the server? | Both agreed in principle, 2026-12-25. The [contracts](api-requirements.md) still need approval |
| U7 | One page for products and stock? | Yes, with tabs and the addresses of today, 2026-12-25 |
| U8 | May the demo fill a basket? | Yes, only in the browser, 2026-12-25 |
| U9 | Publish each milestone, or everything at the end? | Each milestone, 2026-12-25. For some weeks, new and old pages stand next to each other in the same colors |
| U10 | Playwright and axe as new tools for tests? | Yes, 2026-12-25. They are not a part of what visitors load |
| U11 | The contracts of API-1 and API-2? | Agreed in principle, 2026-12-25. The exact answers are checked in the pull request of each one. If one is dropped, the design works with [small losses](api-requirements.md#if-the-additions-are-not-approved) |

No question about the design is open. The start of Phase 8 needs its own approval.

## Risks

| Risk | Answer |
|---|---|
| Tests search by label and role, so many may break | Keep the labels, change the layout. Milestone 8.1 shows how many are affected |
| It collides with Phase 7, which also changes the sign-in and the requests | Start after Phase 7 is live |
| A redesign grows without end | Only the ten milestones. New ideas go to the backlog |

## Rollback

Each milestone can be reverted alone, and Vercel can go back to the last version at once. The two additions on the server only read, and the old web app ignores them.
