# UI-001: the final design

On 25 December 2026 the owner approved **variant B, Dark Sidebar**, as the direction, with the best parts of A and C. This page shows the finished design. **Building it is not approved.** Nothing in the application changed.

## See it

1. Open [prototype.html](prototype.html) in a browser. It is one file and needs no server.
2. Press **Try the demo**, or press **All screens** in the yellow bar and choose from 58 views.
3. The yellow bar also changes the role, the state and light or dark. It is not a part of the product.

Every button works. All data is invented and gone after a reload. The file asks no other site for anything until you press **Load the real font**.

| More | |
|---|---|
| [Design system](design-system.md) | Colors, type, spaces, every part and its rules |
| [Screens and workflows](screens.md) | Every screen, address, role and state |
| [Server requirements](api-requirements.md) | What exists, two additions, measurements |
| [Phase 8 plan](phase-8-plan.md) | Ten milestones |
| [Specification](spec.md) | Goals, requirements, decisions |
| Earlier steps | [Audit](audit.md), [three directions](directions.md), [three variants](refined.md) |

## One design from three

| From | Taken |
|---|---|
| **B, Dark Sidebar** | Navy menu, light workspace, dashboard band, clear order of importance, the brand |
| **A, Premium Light** | White sign-in page, quiet forms with room, first steps for a new shop |
| **C, Minimal Enterprise** | Dense tables, sorting and filters in one row, tabs for the stock, shortages first on a phone |

**The sign of StockLedger** is a level with a mark. The bar is what is on the shelf, the mark is the reorder level. It is in the logo, each stock number, the purchase orders, the sales chart and the waiting screen.

From well-known products only principles were used, no screen, name or picture: a quiet menu and one search (Linear), a figure next to its comparison (Stripe), details beside the list (Shopify), one type family and thin lines (Vercel), filters in the address (GitHub), empty pages that help (Notion).

## Before and after

Both sides show the same invented data in the same window. The left side is the real application of today.

![Dashboard and new order, today and new](images/final/before-after-1.webp)
![Stock, orders and sign-in, today and new](images/final/before-after-2.webp)
![Phone, today and new](images/final/before-after-phone.webp)

| Counted without scrolling | Today | New |
|---|---|---|
| **Laptop, 1366 × 768** | | |
| Products that need stock, on the dashboard | 0 of 5 | **5 of 5** |
| Complete rows in the stock list | 5 | **9** |
| Complete rows in the order list | 7 | **13** |
| Complete products in New order | 5 | **12** |
| **Place order** with two products in the basket | 151 px below the edge | **Visible**, also with three |
| **Phone, 390 × 844** | | |
| Rows in the stock list | 3, stock and actions outside the view | **5**, with everything important |
| Way to **Place order** | About 2,100 px of scrolling | A bar that is always visible, then one sheet |

## Laptop

![Products, details, movements, categories, order, customers](images/final/desktop-1.webp)
![Purchasing, reports, users](images/final/desktop-2.webp)

## Roles, search and waiting

![Employee, demo, search, notifications, profile, server is starting](images/final/roles.webp)

## Tablet and phone

![Tablet](images/final/tablet.webp)
![Phone](images/final/phone.webp)

## States

![Loading, empty, errors, refusals and questions](images/final/states.webp)

## Dark theme

![Dark theme](images/final/dark.webp)

Designed now, switched on in the last milestone, 8.10.

## Dashboard: where each figure comes from

| Figure | Source | Roles |
|---|---|---|
| Sales today and this month, orders today, pending, low, out of stock | `/api/dashboard/summary` | All |
| Profit, stock value | The same answer. The server leaves them out for employees | Administrator, demo |
| Sales chart, comparison | `/api/reports/sales`. The comparison is left out when the earlier period has no order | Administrator, demo |
| Products that need stock | `/api/reports/low-stock` | All |
| Orders by status | API-2, or three small requests | All, employees own only |
| Recent orders | `/api/orders` | All, employees own only |
| Top products | `/api/reports/top-products` | Administrator, demo |

While checking this list, three numbers of the first draft had no source on the server: the number of products under the stock value, the numbers in the stock filter, and a total of all selling prices. They were removed.

## Accessibility

Goal: WCAG 2.2 AA. Checked in the prototype on 25 December 2026, with Chromium 160, Firefox 150 and WebKit 26.4 (the engine of Safari).

| Check | Result |
|---|---|
| Automatic check with axe, 82 views, light and dark, laptop and phone | 328 page states **in each browser**, no finding |
| Workflows with mouse and keyboard | 55 of 55 in each browser |
| Ten widths: 320, 360, 390, 430, 768, 1024, 1280, 1366, 1440, 1920 px | 820 page states in each browser. No sideways scrolling, cut text, overlapping or unreachable control, none smaller than 24 × 24 px |
| Zoom 67% to 400% | 820 page states in Chromium, no finding |
| Page that is left alone | No request |

Found and corrected on the way, so that the build can avoid it:

| Finding | Correction |
|---|---|
| Invisible sort buttons could still be reached with the keyboard on a phone | The table head is really removed there, sorting is a list |
| Pages without a main title when access was denied or data was loading | Every state has a title |
| Two links were lower than 24 px | Larger |
| At 175% zoom the basket had almost no room | Nothing sticks to the edge in low windows |
| Messages covered the buttons of a panel | They moved to the lower left |
| Safari does not focus a clicked button, so the cursor got lost after closing | The page remembers the button itself |

**Not checked:** a screen reader used by a person, a real phone, and real users. All three are in milestone 8.9. An automatic check finds only a part of all problems. And the prototype is not the application: each milestone is checked again.

## Performance

| Question | Answer |
|---|---|
| Does the new look make the server work more? | No. The dashboard sends 6 requests of its own, today 5. New order sends 2, today 3. See [requests](api-requirements.md#requests-of-each-page) |
| Can the server still sleep? | Yes. No request on a timer. The only timer counts the seconds while the server starts |
| Is the first load smaller? | Yes, possible: 439 kB today, 245 kB in a [trial](phase-8-plan.md#trial-pages-on-demand) that loads pages when they are opened. The new parts will add a little |
| Do long lists get slow? | No. One page of 20 rows, at most 100, is in the browser. The largest view has 764 elements |
| New libraries for the visitor? | None. One font file from the own site replaces two families from Google |
| Railway | No change of memory, sleeping, connections, start or backups. Two additions only read, and need a normal release |

These are facts about the design. The speed of the built application is measured in Phase 8, before and after.

## Known limits

- The order filter needs two lines at 1366 px. At 1440 px it fits in one.
- Movements exist for one product at a time, because the server offers it like that.
- Shop settings are not in the menu, because the application has none.
- The prototype shows profit as the server calculates it today, [including the collected tax](api-requirements.md#found-on-the-way-not-a-part-of-ui-001). BUG-008 is corrected before Phase 8.
