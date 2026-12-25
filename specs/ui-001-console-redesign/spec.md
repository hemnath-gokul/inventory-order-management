# Feature specification: a clearer console (UI-001)

**Created:** 2026-12-25. **Status:** draft for the owner. Stockroom is chosen as the foundation. The final design is not approved and nothing is built. **Planned for:** Phase 8, confirmed by the owner on 2026-12-25

Evidence: [audit.md](audit.md). Look: [refined.md](refined.md) with a [prototype](prototype.html), and the first [three directions](directions.md). Building blocks: [design-system.md](design-system.md).

## Goal

A cashier finishes an order without searching for the button. A stock keeper sees first what is missing. Both also on a phone.

## Scope

**In:** layout, navigation, New Order, tables on a phone, dashboard, sign-in and waiting screen, search for everything, colors and type in one place, accessibility gaps. The dark theme is designed. Whether Phase 8 builds it is decision U4.
**Out:** new business functions, new roles, any change of the server's rules, a second language, a landing page.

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
- **UI-10** Each figure comes from an answer that exists, or from an addition the owner approved. See the table in [refined.md](refined.md).
- **UI-11** A button that is switched off in the demo stays visible and says why.

## Order of work

Each step is its own pull request and can go live alone.

| Step | Content | Visible change |
|---|---|---|
| T1 | Move all colors into the theme, skip link, contrast, table names | Almost none |
| T2 | Load screens when needed | Faster start |
| T3 | Navigation in groups | Small |
| T4 | New Order on a laptop and a phone | Large |
| T5 | Lists and filters on a phone, filters in the address | Large |
| T6 | Dashboard and charts | Large |
| T7 | The chosen look with sign-in and waiting screen, screenshots in the README, the dark theme if U4 says so | Large |

## Done when

- The existing frontend tests pass, changed only where a label or place changed on purpose.
- New tests for the stories, and a check in Chromium, Firefox and WebKit at 375, 768 and 1366 px.
- Ten products can be ordered with the keyboard alone.
- An automatic accessibility check finds no serious problem on any screen, and one screen reader was tried by hand.

## Decisions for the owner

| ID | Question | Suggestion |
|---|---|---|
| U1 | Which of the three looks? | **Answered on 2026-12-25: Stockroom**, as the foundation, not as the final design |
| U2 | Is New Order used more on a laptop or on a phone? | Support both, design the laptop first |
| U3 | MUI 6 stays, or upgrade first? | Stay. The theme covers all three looks |
| U4 | Dark theme in Phase 8 or later? | Prepare the colors now, switch it on last |
| U5 | Which refined variant: A, B or C? | B, Dark Sidebar |
| U6 | Which additions on the server? | A stock filter for products, and three order counts |
| U7 | One page "Products and stock"? | Yes |
| U8 | May a demo visitor fill a basket without ordering? | Yes |

Details: [refined.md](refined.md)

## Risks

| Risk | Answer |
|---|---|
| Tests search by label and role, so many may break | Keep the labels, change the layout. Step T1 shows how many are affected |
| It collides with Phase 7, which also changes the sign-in and the requests | Start after Phase 7 is live |
| A redesign grows without end | Only the seven steps. New ideas go to the backlog |

## Rollback

Only the web app changes. Each step can be reverted alone, and Vercel can go back to the last version at once.
