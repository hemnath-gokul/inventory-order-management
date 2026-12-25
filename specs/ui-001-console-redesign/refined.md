# UI-001: Stockroom, refined

> **This was the step before the [final design](final-design.md).** The owner chose variant B on 25 December 2026, with parts of A and C. Its decisions are in the [specification](spec.md).

The owner chose **Stockroom** as the foundation on 25 December 2026. This page shows it in three finished variants. Nothing in the application changed.

## See it

1. Open [variants.html](variants.html) in a browser. It is one file and needs no server.
2. Press **Try the demo**. The waiting screen runs for nine seconds here. In real life it is about 30.
3. Use the yellow bar to change the variant, screen, role, state and theme. **Compare A, B and C** puts all three side by side. The bar is not a part of the product.

It works: a basket, an order, a stock adjustment, search with Ctrl + K, light and dark. All data is invented and gone after a reload. The file asks no other site for anything until you press **Load the real fonts**, which uses Google Fonts. The pictures below have the real fonts.

## The idea

**One sign for the whole product: a level and its mark.** The bar is what is on the shelf. The upright mark is the reorder level. A bar that stops short of the mark means: buy.

| Where | What the mark means |
|---|---|
| Products, New order, dashboard | The reorder level |
| Sales chart | The same day a week earlier |
| Logo | Three shelves and one mark |
| Waiting screen | The three shelves move slowly while the server starts |

The logo is drawn for StockLedger as a small SVG, in one or two colors, and can still be read at 24 px.

What was used from elsewhere, as a principle and without copying a screen:

| Source | Idea |
|---|---|
| Account book | Each stock movement shows Before, In, Out, After, with a double line at the end |
| Shelf label | Products as large buttons with the price first |
| Linear | A quiet menu in groups, and one search for everything |
| Stripe | A figure is always next to its comparison |
| Shopify | Product details open beside the list, so the place in the list is kept |
| Vercel | One type family, few sizes, thin lines instead of shadows |

## The three variants

Same data, same steps, same rules. Only the look and the arrangement differ.

![All three dashboards](images/refined/compare-desktop.png)
![All three on a phone](images/refined/compare-phone.png)

| | A, Premium Light | B, Dark Sidebar | C, Minimal Enterprise |
|---|---|---|---|
| Menu | White | Deep navy | Light grey, compact |
| Dashboard starts with | Today's sales and the chart | Four figures on a navy band, then sales beside shortages | Four small figures, then shortages |
| Type | Plus Jakarta Sans | Geist | IBM Plex Sans |
| Accent | `#2456D6` | `#1561B8`, navy `#0B1D36` | `#0F4C81`, dark buttons `#17283F` |
| Surfaces | Cards, corners 10 px, a very light shadow | Cards, corners 8 px, no shadow | Lines instead of cards, corners 4 px |
| Shortages visible at 1366 × 768 without scrolling | **0 of 5** | 5 of 5 | 5 of 5 |
| Products visible at 1366 × 768 | 7 | 7 | 11 |
| **Place order** visible with three products | Yes | Yes | Yes |
| Best for | A friendly first impression | A first impression, and daily work | People who work in it all day |
| Weak | Close to many light tools. Shortages are below the fold | The navy band costs height on a phone | Dry in a portfolio. Small type is tiring for some |

| Desktop | Phone |
|---|---|
| A: [dashboard](images/refined/a-dashboard-desktop.png), [new order](images/refined/a-new-order-desktop.png) | [dashboard](images/refined/a-dashboard-phone.png), [checkout](images/refined/a-new-order-phone.png) |
| B: [dashboard](images/refined/b-dashboard-desktop.png), [new order](images/refined/b-new-order-desktop.png) | [dashboard](images/refined/b-dashboard-phone.png), [checkout](images/refined/b-new-order-phone.png) |
| C: [dashboard](images/refined/c-dashboard-desktop.png), [new order](images/refined/c-new-order-desktop.png) | [dashboard](images/refined/c-dashboard-phone.png), [checkout](images/refined/c-new-order-phone.png) |

## Recommendation: B, Dark Sidebar

- It answers both questions of a shop owner on one laptop screen: how is business, and what must I buy. A does not.
- It is recognized in a small picture, for example in a README or a list of projects. C is not.
- The sign-in page, the waiting screen and the app belong together through the same navy.

Take one thing from C: its tighter rows as a later choice for long tables. It is not a part of UI-001.

![Variant B](images/refined/b-dashboard-desktop.png)

## What a recruiter sees first

![Sign in](images/refined/b-sign-in.png)
![The server is starting](images/refined/b-server-starting.png)

- **Try the demo** is the first button. The form for staff is below it.
- The waiting screen says what is ready, what is starting and what comes next. It counts real seconds and shows **no percentage**, because nobody knows one.
- It says honestly that the free server sleeps. The time next to it can be used to learn three things about the product.
- After 60 seconds the text changes. After three minutes there is a clear end with **Try again**.
- The demo opens by itself. Cancel is always possible.

## All screens

![Screens](images/refined/b-screens.png)
![States](images/refined/b-states.png)
![Phone](images/refined/b-phone.png)
![Dark theme](images/refined/b-dark.png)

| Asked for | In the prototype |
|---|---|
| Sign-in, demo, server start | Sign in, also with errors, waiting and "did not start" |
| Dashboard, products, product details, adjustment | Yes, also "Receive stock" |
| New order, orders, reports, notifications | Yes |
| Menu and checkout on a phone | Five buttons at the bottom, a basket bar, the basket as a sheet |
| Loading, empty, validation, server unavailable, success, switched off in the demo | Yes. Change **State** or **Role** in the yellow bar |

Customers, Suppliers, Purchase orders, Reorder suggestions and Users only show a note. They exist today and would use the same table, filters and panel. Categories is not in the new menu, see decision U7.

## Data: what exists, what is missing

Checked in the code, not guessed.

| On the screen | Exists today? | Source or missing part |
|---|---|---|
| Sales and profit, today and this month, orders today, pending orders, low and out of stock, stock value | Yes | `/api/dashboard/summary` |
| Sales chart, 7 and 30 days, 12 months | Yes | `/api/reports/sales`. Days without a sale are missing in the answer, the web app adds a zero |
| Comparison with an earlier period | Yes, one more request | The same report with earlier dates. Today is not over, so the text says "all of last Friday" |
| Top products, sales by category, CSV | Yes | `/api/reports/...` |
| Products that need stock | Yes | `/api/reports/low-stock` |
| Recent orders | Yes | `/api/orders` |
| Orders by status for a period | **Not in one answer** | Three requests to `/api/orders` work. Better: one new answer with three counts |
| Products and stock on one page | **One small addition** | `/api/products` has price, quantity and reorder level, but no filter for "out" or "in stock". `/api/inventory` has the filter, but no price |
| Before, In, Out, After | Yes | `/api/inventory/{id}/movements` |
| Opening and closing stock of a whole day | **No** | A new answer. Not used in this design |
| Search for everything | Yes, three requests | Products, orders and customers each have a search. Start after two letters and a short pause |
| Notifications | Yes, only for low stock | No other kinds are shown, because none exist |
| Light or dark | Yes | Kept in the browser |

No change of the database is needed.

## Who sees what

The server decides, as today. The design only follows.

| | Administrator | Employee | Demo |
|---|---|---|---|
| Sales today, orders today, shortages | Yes | Yes | Yes |
| Sales this month in the design, profit, stock value, reports | Yes | No | Yes |
| Orders | All | Own | All, staff emails masked |
| Cost of a product | Yes | Hidden | Yes |
| Receive stock, take orders | Yes | Yes | Visible, switched off, with the reason |
| Adjust stock, add products, order from suppliers | Yes | Not shown | Visible, switched off, with the reason |
| Mark notifications as read | Yes | Yes | Switched off |

**One new idea:** a demo visitor may fill a basket and see the total, but cannot place the order. Today the page says "Access restricted", so a recruiter never sees the best screen. The server needs no change, because the demo may already read products and customers. See decision U8.

## Quality, measured in the prototype

| Check | Result |
|---|---|
| Automatic accessibility check with axe (WCAG 2.2 A and AA, and good practice) | 132 combinations of screen, variant and theme. No finding, also none for contrast |
| Sideways scrolling | None in 198 combinations at 320, 390, 768, 1024, 1366 and 1920 px |
| Steps with keyboard and mouse | 33 of 33, for example search, panel, order, limit of stock, adjustment, refusal in the demo |
| Size of buttons and links | None below 24 × 24 px |
| Requests to other sites | None without the font button |
| Timers | Only the seconds counter while the server starts. None after it |
| Less motion | Animations stop when the system asks for it |

**Not checked:** a screen reader used by a person, Firefox and Safari, a real phone, and real users. The prototype shows the design. It does not prove the speed of the later application.

## Technology

| Topic | Judgment |
|---|---|
| Stack | React, TypeScript, Vite, MUI 6, TanStack Query and Recharts stay. Nothing in the design needs more |
| Reuse | Seven shared parts cover all screens: menu, page head, filter bar, table with a phone form, level, side panel, form. See [design-system.md](design-system.md) |
| Drawing speed | The level is two elements with CSS. A list redraws only on a change, never on a timer |
| Size | No new library. One font family from the own site instead of two from Google. Reports and charts load when they are opened, so the first load must become smaller than today's 439 kB |
| Free hosting | The web app is static. No request in the background, so the server can sleep. Notifications load when a page opens, as today |

## How much work

| | A | B | C |
|---|---|---|---|
| Theme and menu | Small | Medium: a second set of colors for navy | Small |
| Tables and forms | Medium | Medium | Large: denser on a laptop, but larger on touch screens |
| Dashboard | Medium | Medium | Medium |
| Sign-in and waiting screen | Small | Small | Small |
| Dark theme | Medium | Medium | Medium |
| Together | Medium | Medium | Medium to large |

The steps in the [specification](spec.md) stay the same for all three. The variants share about everything except colors, sizes and the order of the dashboard, so a later change of mind is not lost work.

## Decisions that remain

| ID | Question | Suggestion |
|---|---|---|
| U5 | Which variant: A, B or C? | B |
| U2 | Design the laptop first, or the phone? | Laptop first, both fully supported |
| U3 | Stay with MUI 6? | Yes |
| U4 | Dark theme in Phase 8 or later? | Prepare the colors now, switch it on as the last step |
| U6 | Which additions on the server? | The stock filter for products and the three order counts. Both are small and only read |
| U7 | One page "Products and stock" instead of Products, Inventory and Categories? | Yes. Categories become a filter with "Manage categories" for administrators |
| U8 | May a demo visitor fill a basket? | Yes. The order stays impossible |

The rule for using a refresh token again within 60 seconds is a question of Phase 7. It is not a part of this design.
