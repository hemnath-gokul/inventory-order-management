# Bug fix: a changed cart after a lost answer becomes a second order without a warning

**ID:** BUG-010, from question B1 of [BUG-007](../bug-007-order-replay/spec.md#question-for-the-owner). **Created:** 2026-12-26, against `a5a250d`. **Approved:** 2026-12-26, up to a draft pull request. **Status:** built and tested on a computer, not merged, not live. Work list: [tasks.md](tasks.md).

## Problem

Priya presses **Place Order**. The server saves the order, but the answer gets lost. Priya does not know that the order exists.

| What Priya does next | Before this change |
|---|---|
| Presses Place Order again | Safe. The same key returns the saved order |
| Changes the quantity, then presses Place Order | A new key and **a second order**, without a warning |
| Reloads the page, or looks at Orders and comes back | The cart and its key are gone. Entering the order again gives **a second order** |

## Requirements

| ID | Requirement |
|---|---|
| **CR-01** Warning | When the server gave no clear answer, the page says that the last order may have been saved |
| **CR-02** Safe repeat | Place Order with the same content sends exactly the first request again, with its original key. The order of the lines does not matter |
| **CR-03** No accidental second order | With other content, Place Order asks first. Only a confirmed second order gets a new key |
| **CR-04** Way back | One button restores the last order as it was sent: products, quantities, customer, discount and notes |
| **CR-05** Recovery | After a reload, or after looking at Orders, the page shows the last order again with the warning and the original key. This also holds when the page was left before any answer came |
| **CR-06** Way out | One button says that the order was saved, and empties the cart |
| **CR-07** No false alarm | A clear refusal (4xx), or a request that was never sent, gives no warning. A refused repeat of an unanswered order keeps it, because the first request can still arrive |
| **CR-08** One user only | What is kept belongs to one user. It is removed at sign-out, at a forced sign-in and when another user signs in, and never shown to anyone else. A late answer of an earlier session writes nothing |
| **CR-09** Nothing else | No change of the server, the database or the API. Nothing is sent by itself |

## Design

The sent order is kept in `sessionStorage` of the tab, like the session itself, from the moment of sending until the result is known. It holds the key, the id of the user, the request and the form. The application removes it when a session ends, together with all other loaded data.

| Alternative | Judgment |
|---|---|
| Only in the memory of the page | Lost by a reload and by "Check Orders", exactly when it is needed |
| `localStorage` | Stays after the tab is closed, on a computer that several people use |
| Ask the server by key whether the order exists | A new endpoint. The safe repeat already gives the answer |
| Repeat by itself | Belongs to feature 001, with its own rules |

### Limits

- After a sign-out nothing is kept, also not for the same person. The message at sign-out already says to check first. Keeping a cart across a forced sign-in stays a [separate task](../../BACKLOG.md#keep-the-cart-after-a-forced-login--not-started).
- Only the last order is remembered. Who confirms a second order gets no more warnings about the first.
- Another tab knows nothing about it. Closing the tab removes it.

## Tests

Written first, in `UnansweredOrder.test.tsx`, and in `SessionChange.test.tsx` with the whole application. 18 new tests. 14 failed on the old page. The other 4 say when there must be no warning, and passed before too.

One older test in `CartStockRefresh.test.tsx` changes the cart after a lost answer. It now also confirms the second order.

| Check on 2026-12-26 | Result |
|---|---|
| Tests of the web app | 294 passed, 276 before |
| Lint, types, production build | Pass |

### Real browser

Chromium with the real server of `a5a250d`, on an isolated copy. The server saved the order, then the answer was cut off. 16 of 16 checks passed.

| Case | Result |
|---|---|
| Place Order again | Same key and content, one order, stock taken once |
| Quantity changed, Place Order, Cancel | Nothing is sent |
| Back to the last order, Place Order | Same key, one order |
| Reload, then Place Order | Cart, warning and key are back, one order |
| The request never reached the server | No order. The repeat saves it once |
| Check Orders, back, "It was saved, empty the cart" | The order is in the list, the cart is empty, nothing is sent |
| Second order confirmed with a double click | One more order with its own key |
| Sign out, another user signs in | Empty cart, no warning, nothing kept in the tab |
| Phone width, 375 px | No sideways scrolling |

**Not checked:** Firefox and WebKit. The browsers on this computer do not fit the installed test library.

## Rollback

Revert the commits. Only the web app changes. An entry left in a tab is ignored by the version before and disappears with the tab.
