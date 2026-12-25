# UI-001: audit of today's interface

25 December 2026, `main` at `227df0e`. Sixteen screens in the code. Nine and the sign-in were opened in Chromium with sample data at 1366 × 768 (a common laptop) and 375 × 760 (a phone). Nothing was changed.

**Result:** a clean and consistent base. It does not look unfinished, it looks ordinary. The largest problems are on the phone, in New Order and in how the dashboard uses its space.

## What is good and must stay

- One page header, one table, and shared empty, error and loading states.
- One font, one color set, and numbers that line up in columns.
- No screen scrolls sideways on a phone.
- Every table row can also be opened with the keyboard, through its button.
- Every button and link on the screens that were opened is at least 24 × 24 pixels.
- Text, blue, green, amber and red have enough contrast (5.0 to 17.9, needed: 4.5).
- Each screen has its own title in the browser tab.

## Findings

| # | Finding | Evidence | Weight |
|---|---|---|---|
| 1 | On a phone, tables hide more than they show | 429 px of the order table, 467 px of products and 512 px of inventory are outside the view. Total, stock and actions are hidden | High |
| 2 | On a phone, filters push the content away | The first order starts at 628 px of 760 | High |
| 3 | In New Order, the cart is hard to reach | On a laptop, **Place Order** is below the edge. On a phone the page is 3,018 px high, and the cart comes after 12 products | High |
| 4 | Selection lists stop at 100 entries | Customers, suppliers and products of a purchase order use `size: 100`. The next one cannot be chosen | High, a wrong result |
| 5 | The dashboard does not lead to work | Five equal numbers first. The low-stock list, the only part to act on, starts at 1,346 px on a laptop and 2,542 px on a phone | Medium |
| 6 | The sales chart can mislead | A curved line suggests values between days. Days without a sale are left out instead of shown as 0 | Medium |
| 7 | Keyboard users pass 14 elements before the content | There is no "Skip to content" link | Medium, WCAG 2.4.1 |
| 8 | The teal text of the demo label has too little contrast | 3.7, needed: 4.5 | Medium, WCAG 1.4.3 |
| 9 | Twelve menu entries in one list, without groups | Selling, stock and buying are mixed | Medium |
| 10 | Three date formats | `25-12-2026` in fields, `Dec 25, 2026` in tables, `2026-12-25` in reports | Low |
| 11 | All tables have the same name for screen readers | `aria-label="Data table"` | Low |
| 12 | Every screen is loaded at the start | One file, 1,478 kB, 439 kB compressed | Medium, roadmap 012 |
| 13 | Colors are written into pages | 28 places in 8 files repeat a color instead of using the theme | Low, but it blocks a new look |
| 14 | Filters are lost on the way back | Only two screens keep anything in the address | Low |

## Not checked

Real people, a real screen reader, a touch screen and dark mode (there is none). The other six screens were read in the code only.
