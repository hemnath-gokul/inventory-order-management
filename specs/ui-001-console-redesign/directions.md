# UI-001: three visual directions

[directions.html](directions.html) shows all three in a browser. It is a picture made of HTML, with one invented shop and the same numbers everywhere. It is not a part of the application. The page asks no other site for anything. Only its button loads the real fonts from Google Fonts. The pictures below were taken with the real fonts.

**The owner chose Stockroom on 25 December 2026** as the foundation. The refined design with three variants is in [refined.md](refined.md). This page stays as a record of the first comparison.

## Stockroom

Today's blue, made calmer. The new element is a level bar with a mark at the reorder level.

![Stockroom on a desktop](images/stockroom-desktop.png)
![Stockroom on a phone](images/stockroom-phone.png)

| | |
|---|---|
| Colors | Blue `#0F4C81`, ink `#16202C`, soft text `#475569`, line `#DBE2EA`, amber `#B45309`, red `#B91C1C`, white |
| Type | Plus Jakarta Sans, as today. One family, weights 400 to 700 |
| Navigation | Left, in four groups: Sell, Stock, Buy, Manage. On a phone one Menu button |
| Dashboard | The shortage first, with its button. Below: sales by day and the orders to complete |
| Good | Looks like a mature business tool. Works for every screen. A shortage is seen before it is read. On a phone the bar stays |
| Weak | The least surprising of the three. The quality must come from details |
| Work | Small to medium. New: `StockLevel`, grouped navigation, one answer that contains the reorder level (exists) |

## Account book

From the red account books of Indian shops: what came in, what went out, what is left.

![Account book on a desktop](images/account-book-desktop.png)
![Account book on a phone](images/account-book-phone.png)

| | |
|---|---|
| Colors | Red `#8F1D2C`, green for "in" `#17653A`, brown for "out" `#8A4B08`, rule `#D9C3C6`, white |
| Type | Mukta. It also has Devanagari, useful for Hindi or Marathi later |
| Navigation | A red spine on the left. On a phone tabs like the index of a book, which scroll sideways |
| Dashboard | Two facing pages: sales of the week with a total, and what is to settle |
| Good | The easiest to remember. Fits the name and the stock ledger, the best part of the code |
| Weak | Red is also the color of errors, so both must stay different. Charts and cards need their own solution. Hidden tabs on a phone |
| Work | Medium. "Opening, in, out" of a day needs a new server answer |

## Shelf label

From the price labels on a shop shelf, for the person at the till.

![Shelf label on a desktop](images/shelf-label-desktop.png)
![Shelf label on a phone](images/shelf-label-phone.png)

| | |
|---|---|
| Colors | Yellow `#FFD21F`, black `#17181C`, floor grey `#ECEEF0`, sold out `#CFD3D9`, white |
| Type | Barlow, and Barlow Condensed for prices and headings |
| Navigation | A bar at the top. On a phone it wraps into two rows |
| Dashboard | What to reorder as labels, then sales by day, and today's total with **New order** |
| Good | The fastest for selling. Large prices and targets, good on a touch screen |
| Weak | Tiring for long lists and reports. Looks like a till, not like a management tool. Twelve menu entries do not fit in the bar |
| Work | Medium to large. Tables, reports and administration need a second, quieter style |

## Technology, for all three

| Part | Suggestion | Why |
|---|---|---|
| Base | React 18, TypeScript, Vite, as today | Nothing here needs a change |
| Components | MUI 6 with an own theme | Keyboard and screen reader support stay. The look comes from the theme |
| Data | TanStack Query, as today | No change |
| Charts | Recharts, loaded only where needed | Columns with a zero for each day without a sale |
| Fonts | Served from the own site | No request to Google, faster first picture |
| Not needed | Tailwind, a second component library, an animation library, an admin template | More code and more weight without a finding that asks for it |

The base is the same, so the choice is about the look, not about a technical risk.

## Which one looks most like a professional product?

**Stockroom.** Grouped navigation, one clear task at the top and quiet tables are what people know from business software. The level bar gives it one element of its own.

## What a recruiter sees

1. **The waiting screen**, if the server sleeps. A start takes about 30 seconds. No design changes this, so this screen must look finished too, and the README needs pictures.
2. **The sign-in page** with "Try the demo". It is not in the mock-ups yet.
3. **The dashboard.** This is the real first impression. A headline such as "3 products need stock" explains the product without words of advertising.
4. **Lists, a product, an order.** The demo is read-only, so **New Order is not visible**. The best parts of the checkout can only be shown with a picture or a short video in the README.

| | Stockroom | Account book | Shelf label |
|---|---|---|---|
| First thought | "This is a real tool" | "This is different, and it has an idea" | "This is a till" |
| Remembered next day | Less | Most | Yes, for the color |
| Risk | Looks like others if details are weak | Taste. Some may find it old | Its best screen is hidden in the demo |

**Suggestion:** Stockroom, plus the table "Opening, In, Out, Left" from Account book as a later step for the stock history. That table shows the idea of a ledger better than any slogan. It needs a new server answer, so it is not a part of UI-001.

## Still missing in the mock-ups

Most of this is now in the [refined design](refined.md). Tests with a screen reader and with real people are still open.

| Missing | When |
|---|---|
| Sign-in page and waiting screen | Right after the choice, because a recruiter sees them first |
| Empty, error and loading states, dialogs and forms | Before step T1 |
| The cart bar on a phone, and the open menu | With step T4 and T3 |
| Order details, reports with filters, long lists with pages | With step T5 and T6 |
| The read-only notice of the demo | With step T3 |
| Tests with a screen reader and with real people | Before step T7 |

## Contrast

Calculated for the text colors. WCAG AA asks for 4.5.

| | Lowest value | Where |
|---|---|---|
| Stockroom | 6.5 | The words "below the mark" |
| Account book | 6.8 | The numbers in "Out" |
| Shelf label | 5.1 | Sold out products |
