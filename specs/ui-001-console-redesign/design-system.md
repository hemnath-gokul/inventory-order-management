# UI-001: assessment of the design system

**Result:** keep MUI 6 and build a proper theme on it. A change of library would cost weeks and solve none of the findings in the [audit](audit.md).

## What exists

| Part | Today | Judgment |
|---|---|---|
| Colors | 14 in `theme.ts`, and 28 repeated codes in 8 files | Good set, not used everywhere |
| Type | Plus Jakarta Sans, IBM Plex Mono for numbers of orders and products | Fine. Loaded from Google at the start |
| Sizes of type | MUI defaults, 6 own sizes in pages | Add to the theme |
| Spaces | MUI steps of 8 px | Good |
| Corners | 8 px everywhere | One value for everything looks uniform |
| Borders | `#E2E8F0` around every box | Weak contrast (1.2). Fine as decoration, not as the only edge of a control |
| Header, empty, error, loading | One component each | Good |
| Tables | `DataTable` in 9 screens, own tables in 6 screens and 1 dialog | No form for a phone |
| State labels | One component for each kind | Good, always with a word |
| Charts | Recharts with color codes in the page | Move the colors to the theme |
| Icons | MUI Outlined | Good, one family |

## What is missing

| Part | Use |
|---|---|
| Names by meaning: `stock.low`, `stock.out`, `money.in`, `chart.1` to `chart.6` | A new look changes one file |
| `ResponsiveList` | Table on a laptop, short rows on a phone |
| `FilterBar` | Open on a laptop, one button on a phone, state in the address |
| `SearchSelect` | Finds any customer, supplier or product on the server |
| `CartBar` | Total and items at the bottom of a phone |
| `StockLevel` | Stock compared with the reorder level, always with the number |
| `SkipLink` | Keyboard |

Added by the [refined design](refined.md):

| Part | Use |
|---|---|
| `Brand` | Logo as SVG, for the menu, sign-in, waiting and empty states |
| `SidePanel` | Product and order details beside the list. Escape closes it, and the cursor returns to the row |
| `PageHead` | Title, period and main actions in one row |
| `GlobalSearch` | Ctrl + K, with products, orders, customers and pages |
| `BottomBar` | Five places on a phone |
| `ServerStart` | The waiting screen. The logic of today stays |
| `GuardedButton` | Hidden for an employee, or switched off with a reason in the demo |

## Colors by meaning

Proposed names and values for variant B. A and C change only the values.

| Name | Light | Dark | Use |
|---|---|---|---|
| `ink` | `#122033` | `#E8EEF6` | Text |
| `soft` | `#4F6073` | `#A3B4C8` | Second text |
| `line` | `#E0E6ED` | `#24344A` | Lines that only divide |
| `control` | `#7C8A9C` | `#6F839B` | Edge of a field or button |
| `canvas`, `surface` | `#F2F5F8`, `#FFFFFF` | `#0B1420`, `#121E2E` | Page, card |
| `primary` | `#1561B8` | `#2467B8` | Main button |
| `chart` | `#1561B8` | `#4F93DE` | Bars and levels |
| `stock.low` | `#8A4604`, bar `#C26A0E` | `#F2B366`, bar `#D98425` | Low, pending |
| `stock.out` | `#A8201A` | `#FF9C93` | Out of stock, errors |
| `ok` | `#17633D`, bar `#2B8A5A` | `#7FD3A4`, bar `#3C9A68` | In stock, completed |
| `side` | `#0B1D36` | `#071120` | Menu |

Green and orange next to each other are hard to tell apart for some people. So each part of the status bar has a gap, a word and a number.

## Rules

1. A page uses names, never codes. A lint rule can check this.
2. A new component needs two places that use it.
3. Every component has a test for the keyboard and for its empty state.
4. Numbers line up on the right with equal digits.

## Alternatives

| Option | Why not |
|---|---|
| Tailwind with ready components | All 16 screens and most tests would be written again |
| MUI 7 first | A separate upgrade. Nothing in UI-001 needs it |
| A finished admin template | Looks like every other one, and brings much unused code |
