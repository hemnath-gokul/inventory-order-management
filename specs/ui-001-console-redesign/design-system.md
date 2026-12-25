# StockLedger design system

Rules and values for UI-001. The owner approved the look (Dark Sidebar) on 25 December 2026. Nothing here is built yet. Every part can be seen in the [prototype](prototype.html) and is used by the [final design](final-design.md).

**Base:** MUI 6 stays. All values go into one theme file, and pages use names, never codes. Another library would mean writing 16 screens and most tests again, and would solve none of the findings in the [audit](audit.md).

## The sign: a level and its mark

The bar is what is on the shelf. The upright mark is the reorder level. A bar that stops short of the mark means: buy.

| Rule | Value |
|---|---|
| Scale | The mark is always at one third, so all marks in a list stand below each other. A full bar is three times the reorder level or more |
| Colors | Blue when the stock is above the mark, orange at or below it, an empty track at 0 |
| Always with | The number, and the state as a word where a decision is made |
| Mark | Taller than the bar, so it also stands out against the page |
| For screen readers | The bar is hidden, the number and the state are read |
| Also used for | The logo, the waiting screen, deliveries (arrived and ordered), and the sales chart (the same day a week earlier) |

Not used for anything without a target. A bar without a mark is a plain bar.

## Colors

| Name | Use | Light | Dark |
|---|---|---|---|
| **Brand** | | | |
| `navy` | Menu, dashboard band, sign-in | `#0B1D36` | menu `#071120`, band `#0F1D31` |
| `navy-2` | Chosen menu entry | `#1D3A60` | `#1B3155` |
| `sky` | Mark next to the chosen entry, level on navy | `#6FA8FF` | `#6FA8FF` |
| **Action** | | | |
| `primary` | Main button, white text | `#1561B8` | `#2467B8` |
| `accent-ink` | Links and quiet buttons | `#11539E` | `#A5C4FF` |
| `accent-wash` | Chosen option | `#E5EFFA` | `#1B3155` |
| `focus` | Ring around the element with the cursor | `#1561B8` | `#8DB4FF` |
| **Text** | | | |
| `ink` | Text and figures | `#122033` | `#E8EEF6` |
| `soft` | Second text | `#4F6073` | `#A3B4C8` |
| **Surfaces and lines** | | | |
| `canvas` | Page | `#F3F6F9` | `#0B1420` |
| `surface` | Card, table, dialog | `#FFFFFF` | `#121E2E` |
| `sunk`, `head` | Quiet area, table head | `#EEF2F6`, `#F7F9FB` | `#18273A`, `#162435` |
| `line` | Lines that only divide | `#E0E6ED` | `#24344A` |
| `control` | Edge of a field or button | `#7C8A9C` | `#6F839B` |

### Colors with a meaning

Each has a text color, a bar color and a light background. They are used for nothing else, and never without a word.

| Meaning | Words | Text | Bar | Background | Dark: text, bar, background |
|---|---|---|---|---|---|
| Success | In stock, Completed, Received, Active | `#17633D` | `#2B8A5A` | `#E4F3EA` | `#7FD3A4`, `#3C9A68`, `#12321F` |
| Warning | Low, Pending | `#8A4604` | `#C26A0E` | `#FCF0DE` | `#F2B366`, `#D98425`, `#382711` |
| Error | Out of stock, refused, delete | `#A8201A` | `#C93A32` | `#FBEAE8` | `#FF9C93`, `#C93A32`, `#3E1A1A` |
| Information | Ordered, notes, demo | `#11539E` | `#1561B8` | `#E5EFFA` | `#A5C4FF`, `#4F93DE`, `#1B3155` |
| Neutral | Draft, Cancelled, Disabled | `#4F6073` | `#7F8EA1` | `#EEF2F6` | `#A3B4C8`, `#64788F`, `#18273A` |

### Colors in charts

| Part | Light | Dark |
|---|---|---|
| Bars | `#1561B8` | `#4F93DE` |
| Track behind a level | `#E3E9F1` | `#24364D` |
| Mark for the comparison | `#122033` | `#F2F6FB` |

Charts show **one** row of values in one color. Categories and products get bars of the same color with their name next to them. So no chart needs a color key to be understood. The strip "Orders by status" uses the colors with a meaning, with gaps, words and numbers.

### Contrast

Calculated for each pair. WCAG 2.2 AA asks for 4.5 for text and 3 for edges and bars.

| Pair | Light | Dark |
|---|---|---|
| `ink` on `surface` | 16.4 | 14.4 |
| `soft` on `canvas` | 6.0 | 8.7 |
| White on `primary` | 6.1 | 5.7 |
| Status text on its background, lowest | 6.2 | 7.4 |
| `control` edge on `surface` | 3.5 | 4.3 |
| Bars on `surface`, lowest | 3.3 | 3.3 |
| Menu text on `navy` | 10.1 | 11.3 |

The mark on top of a blue bar has 2.7. It is therefore taller than the bar, and the same fact is always written as a number.

## Type

One family, **Geist**, from the own site as one variable file. Today two families come from Google. Figures in tables have equal width.

| Name | Size | Weight | Use |
|---|---|---|---|
| Figure | 30 px | 650 | Four figures of the dashboard |
| Page title | 25 px | 650 | One on each page |
| Panel title, total | 20 px | 650 | Side panel, dialog, basket total |
| Section | 16 px | 650 | Card and table titles |
| Body | 14.5 px | 400 | Text, fields, buttons |
| Table | 13.5 px | 400, main column 600 | Rows |
| Small | 13 px | 400 | Notes under a field |
| Smallest | 12 px | 400 | Codes, axis of a chart |

Fields have 16 px on a phone. Otherwise iPhones zoom in when a field is touched. No capitals for labels. Lines of text stay under 80 characters.

## Space, corners and height

| | Values |
|---|---|
| Space | 4, 8, 12, 16, 20, 24, 32 px |
| Corners | 4 px marks and labels, 6 px fields and buttons, 8 px cards, 10 px dialogs |
| Height 1 | Cards: a thin line, no shadow |
| Height 2 | Menus, lists that open, messages: one soft shadow |
| Height 3 | Dialogs and side panels: a deep shadow and a dark layer behind |
| Dark theme | Lighter surfaces and a thin line replace shadows |

## Page grid

| Window | Menu | Content |
|---|---|---|
| From 1101 px | 232 px wide, can be narrowed to 64 px | Up to 1,440 px wide, two columns where it helps |
| 761 to 1100 px | 64 px, with names as tooltips | One or two columns, the least important table columns go |
| Up to 760 px | Five buttons at the bottom, the full menu under **More** | One column, tables become rows |
| Low windows, or strong zoom | As the width says | Nothing sticks to the edge, so the content keeps its room |

The top bar is 57 px high.

## Icons

One family of line icons, 1.7 px lines, drawn in 24 × 24. Sizes: 14 px in a label, 17 px in a button, 18 px in the menu, 20 px in the bottom bar. MUI's outlined icons stay in the application, because they are already loaded. The logo is the only own drawing. An icon alone always has a name for screen readers and a tooltip.

## Parts

Each part is one component in `frontend/src/components`. "Exists" means that it is extended, not written again.

### Buttons

| Kind | Look | Rule |
|---|---|---|
| Main | Filled blue | One in each view. In a dialog on the right, on a phone at the bottom |
| Second | White with an edge | To the left of the main button |
| Quiet | Blue text | In rows and next to a title |
| Danger | Red text, filled only in the last question | Never the first focus |
| Switched off in the demo | Stays visible, with the reason | `GuardedButton`. The server refuses as well |

36 px high, 42 to 46 px on a phone. The text says what happens: "Add product", then the message "Product added". While saving, the button shows it and cannot be pressed again.

### Fields and forms

- The label is always above the field. "(optional)" marks what may stay empty.
- Help is below the field, the error replaces nothing and says how to correct it.
- Checked when the field is left, and again on saving. The cursor moves to the first wrong field.
- Money has the sign in the label. Numbers accept what the server accepts: see [limits](../bug-004-limits/spec.md).
- Closing with changes asks first: **Keep editing** or **Close without saving**.

### Lists that open, and search fields

Short fixed lists (status, role) use the normal selection field. Customers, suppliers and products use `SearchSelect`: type two letters, get at most ten answers from the server, choose with the arrows and Enter. It never loads a full list. It solves DSA-01.

### Cards

Only for things that belong together and are looked at together. No card inside a card. No card for a single number.

### Tables (`DataTable`, exists)

| Topic | Rule |
|---|---|
| Rows | 41 px, a little more with a code below the name |
| Columns | Name on the left, numbers and money on the right, the status next to what it describes, actions last |
| Head | Stays visible while scrolling. The sorted column shows its direction and has `aria-sort` |
| Sorting | On the server, only by fields that it allows |
| Pages | 20 rows, or 10, 50 and 100. The browser never holds more than one page |
| Row | A click opens the details. The same is a real link or button for the keyboard |
| Actions | At most two words and one icon in a row, the rest in the details |
| Phone | The row becomes two lines: name and most important number, then code and status. **Filters** and **Sort** are buttons |
| Address | Filter, page and sorting are in the address, so back, reload and sharing work |
| CSV | Only where the server has it: sales and stock value |

### Side panels and dialogs

Details open in a panel on the right (`SidePanel`), so the place in the list stays. Forms and questions open in the middle. Both: the cursor moves in, Escape closes, the cursor returns to the row. On a phone they fill the width. A panel has its own address, so today's links to an order keep working.

### Messages

At the bottom left, for nine seconds, and with a button to close them. Never over the buttons of a panel. Errors that need an action stay in the page instead.

### Loading, empty and error

| State | Rule |
|---|---|
| Loading | Grey shapes in the size of the later content, after 0.2 s. Earlier data stays visible while new data loads |
| Empty | Says what will be here and offers the first step |
| No result | Repeats the word and offers **Clear filters** |
| Error | What failed, that nothing was changed, a reference number, **Try again** |
| Not reachable | A strip above the page. What was typed stays |
| Not allowed | Who may do it, and a way back |

### Other parts

| Part | Rule |
|---|---|
| Tooltip | Only for names of icons and values in a chart. Never the only place for something important. Also with the keyboard |
| Status label | Icon, word and background. One component for all kinds |
| Focus | 2 px ring with a 2 px gap, 5.6 contrast. Never removed |
| Tabs | Real links, each with its own address |
| Breadcrumb | Group, page, current view. Not on a phone |
| Search (`GlobalSearch`) | Ctrl + K. Pages at once, products, orders and customers after two letters |
| Chart | Starts at 0. Days without a sale are 0. Values with the pointer and the keyboard, and **Show table** next to it |

### Movement

0.12 s for color, 0.22 s for panels. Only as an answer to an action, and off when the system asks for less motion. The only repeating movement is the logo while the server starts.

## Words

| Use | Not |
|---|---|
| Product code (SKU) | Item number, article |
| Left, reorder at | Quantity on hand, threshold |
| Receive stock, adjust stock | Stock in, correction |
| Basket | Cart (only in the code) |
| Sign in, sign out | Login, logout |
| Purchase order | PO (only in the number) |

Dates: `Today, 4:42 pm`, `Yesterday`, then `23 Dec 2026`. Money: `₹2,68,282` in figures, two decimals in lists and orders.

## Theme and the dark version

1. `theme.ts` gets both sets of values from the start, as CSS variables of MUI (`cssVariables`).
2. Pages use names only. A lint rule refuses color codes outside the theme.
3. Milestone 8.10 switches the dark version on: choice in the profile, first the setting of the system, kept in the browser, no flash at the start.
4. Printed invoices are always light.

## New and changed parts

| Part | Status | Used by |
|---|---|---|
| `theme`, `tokens` | Extend | All |
| `Brand`, `StockLevel`, `StatusLabel` | New. The last one replaces two today | All |
| `AppLayout` with `SideMenu`, `TopBar`, `BottomBar`, `SkipLink`, `PageHeader` | Extend | All |
| `DataTable` with phone rows, sorting and `FilterBar` | Extend | 10 lists |
| `SearchSelect` | New | New order, products, purchase orders, reorder |
| `SidePanel` | New | Products, orders, customers, suppliers, purchase orders |
| `FormDialog`, `ConfirmDialog` | New, exists | All forms |
| `GuardedButton` | New | All actions |
| `GlobalSearch`, `NotificationsBell` | New, exists | Top bar |
| `SalesChart` | New, from two copies today | Dashboard, reports |
| `LoadingState`, `EmptyState`, `ErrorState`, `ServerStatusNotice` | Extend | All |
