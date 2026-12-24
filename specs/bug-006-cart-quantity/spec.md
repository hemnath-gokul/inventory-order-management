# Bug fix: the cart changes the quantity while it is being typed

**ID:** BUG-006. **Created:** 2026-12-25, against `915b203`. **Status:** done on its branch, waiting for review

## Problem

In New Order, the quantity field corrected every key press at once. An empty field cannot be a number, so it became 1.

| What a person does | What happened |
|---|---|
| Clears the field, then types 3 | 13 |
| Types 21 with 20 in stock | 20, without a message |
| Types 1.5 | 1, and then 15 with the next key |
| Types 0 or -3 | 1 |
| Clears the field and presses Place Order | One piece is ordered |

The number on the screen was always the number that was ordered, and the server still checked the stock. So no wrong stock was saved, but a person who does not look twice orders the wrong amount.

## Requirements

- **CQ-01** The field keeps exactly what is typed, also when it is empty.
- **CQ-02** No quantity is ever put in that nobody chose. Only the plus and minus buttons and **Add** change a number.
- **CQ-03** An empty or wrong quantity has a message at the field and blocks Place Order.
- **CQ-04** Only whole numbers from 1 up to the stock can be ordered. The value counts, not its text: `1e1` is 10.
- **CQ-05** Text that the browser cannot read, such as `2e`, is refused and not treated as empty.
- **CQ-06** Without every quantity there is no total. The screen shows a dash, not a wrong amount.
- **CQ-07** The other products in the cart, the discount, the notes and the customer stay as they are.
- **CQ-08** When the server refuses an order because the stock dropped, the cart shows the new limit and keeps the typed quantity. This holds for every product in the cart, also when another page, search or category is shown.
- **CQ-09** One attempt keeps one `Idempotency-Key`. Repeating the same cart uses the same key, a changed cart a new one. A double click sends one request.
- **CQ-10** The server is not changed. Its row locks and stock check stay the last word.
- **CQ-11** A product that was taken out of the catalog says so and blocks Place Order until it is removed.
- **CQ-12** New limits never undo what a person changed in the cart while they were loading.

| Typed | Message |
|---|---|
| Nothing | Enter a quantity |
| `1.5`, `2e`, `-` | Enter a whole number |
| `0`, `-3` | Must be at least 1 |
| More than the stock | Only 20 in stock |
| Anything, when nothing is left | Out of stock |
| Anything, when the product is no longer in the catalog | No longer for sale |

## Design

- A cart line stores the typed text instead of a number. One function, `quantityError`, decides whether it can be ordered. The message, the totals and Place Order all use it, so they cannot disagree.
- The buttons go one step from the typed number and stay inside the limits. From an empty field, plus gives 1.
- Enter in the field does nothing, as before. An order is placed with the button only, so a slip cannot place one.
- The field now carries its own name for screen readers. Before, the name was on the box around it.
- **After a clear refusal (409 or 400)** the stock is loaded again and becomes the new limit, see below. **After a lost answer** the limit stays. The order may exist already, and then its own pieces are missing from the stock. A lower limit would block the safe repeat with the same key. A test written during the work showed this.

### New limits for products that are not on the screen

The review of 25 December 2026 found that only the shown page of 12 products was loaded again. A product from page 1 kept its old limit when the order was placed from page 3, or after another search or category. The server still refused the order, so no wrong stock was saved, but the cart did not say which quantity to change.

| Step | Rule |
|---|---|
| Shown page | Loaded once, as before |
| Cart products that are not on it | `GET /api/products/{id}`, at most five at the same time |
| One of them fails | It keeps its old limit, the others get theirs |
| Another order was sent in the meantime | The late answers are ignored |
| Refusal after a lost answer, with the same key | No limit is changed. The first order may be saved |

So a refusal costs one request plus one for each hidden cart product, and nothing is loaded before a refusal.

The last rule was tested on a real server. When two requests with one key arrive at the same moment, the second one is often refused with "not enough stock", although the first one is saved (37 of 40 tries). Repeating once more returned the saved order every time, and the stock was taken once. The answer of the server is a separate, older problem, see BUG-007 in the [backlog](../../BACKLOG.md).

### Alternatives

| Option | Why not |
|---|---|
| Put 1 back when the field loses focus | Still a quantity that nobody chose |
| Lower the quantity to the stock | The person may not notice, and orders less than the customer asked for |
| Check only when Place Order is pressed | The total would be wrong until then |
| Load the whole catalog after a refusal | Grows with the shop, not with the cart |
| A new address that returns many products by id | Better for very large carts. But the web app goes live before the server, so it would fail until the next manual release |
| Read the numbers from the text of the error | It names the article number and not the product id, and the text may change |

## Not included

- Keeping the cart after a forced login, see the [backlog](../../BACKLOG.md).
- A limit for the total. The server checks it, see BUG-004.

## Tests

`CartQuantity.test.tsx` has 24 tests: clearing and typing again, Backspace, Delete, select all, paste, keyboard only, Enter, both buttons, several products, stock that dropped, a lost answer, the key and a double click. 23 were written before the fix, and 17 of them failed on the old page. The other 6 describe what had to stay the same. The last one was written after the first version of the fix, and failed on it.

`CartStockRefresh.test.tsx` has 13 tests for hidden products: pages, search, category, several products, sold out, no longer sold, changes while loading, failed loading, lost answers and late answers. 11 of them failed before the correction. The other 2 describe what had to stay the same. Switching off either of the two rules for lost and late answers makes a test fail.

## Results

Checked on 25 December 2026. The browser test used a disposable database and real key presses. Nothing was sent to the live website.

| Check | Before | After |
|---|---|---|
| Frontend tests | 215 passed | 252 passed |
| The first 23 new tests on the old page | 17 failed | Passed |
| The 13 tests for hidden products, before that correction | 11 failed | Passed |
| Lint, types, production build, `npm audit` | Pass, 0 findings | The same |

### Real browser

Chromium 27 of 27 checks, Firefox 27 of 27, WebKit 24 of 24. Paste and the Tab order were not checked in WebKit. The checks for hidden products passed 11 of 11 in each of the three.

| Case | Result |
|---|---|
| Clear, then type 3 | Empty with a message and no total, then 3 |
| Backspace, Delete, select all, paste | The field shows exactly the result |
| `35`, `1.5`, `-3`, `0`, `2e`, `-` | The message of the table above, Place Order is blocked |
| Buttons, arrow keys | Stop at 1 and at the stock |
| Enter in the field | No request |
| 15 in the cart, stock drops from 20 to 10, Place Order | Refused. 15 stays with "Only 10 in stock", and the other product is unchanged |
| Double click with a slow server | One request, one order, stock taken once |
| The answer gets lost, Place Order again | Same key, one order, stock taken once |
| Phone width, 375 px | Message visible, no sideways scrolling |
| Products from pages 1 and 3, order from page 3, less stock | Each has its new limit, 9 stays, 3 requests |
| Product hidden by a search, by a category | New limit |
| Product taken out of the catalog | "No longer for sale". After removing it, the rest can be ordered |
| The stock cannot be loaded | The cart and the message stay |
| Lost answer, then a refused repeat, then another repeat | Same key, one order, stock taken once |

**The browser found one thing that the tests had missed.** A quick double click sent two requests, before and after the first version of this fix. The button is disabled only when the page is drawn again, and a second click is faster. The shared key made the server return the same order, so nothing was ordered twice. The page now remembers at once that it is sending. The test clicks twice before the page is drawn, and failed before this change.

## Rollback

Revert the commits of this branch. Only the web app changes, without data, settings or server.

## Checklist

- [x] T1 Failing tests
- [x] T2 New Order page
- [x] T3 Full checks
- [x] T4 Real browser with a disposable database
- [x] T5 Project records
- [x] T6 Correction after the review: products that are not on the screen
