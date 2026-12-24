# Bug fix: an empty number field is saved as 0

**ID:** BUG-005. **Created:** 2026-12-24, against `6567d4e`. **Status:** done, merged on 2026-12-24 (`a7f27d0`) and live

## Problem

`z.coerce.number()` turns empty text into 0. A cleared number field therefore passes the check and 0 is saved, without any message.

| What a person does | What was saved |
|---|---|
| Changes only the **name** of a product whose cost is not known | Cost 0. A new purchase order then suggests 0.00 instead of asking for the cost |
| Clears the target quantity in Adjust Stock and presses Enter | Stock 0, with a stock movement |
| Clears the price of a product | Price 0 |
| Clears the reorder level | 0, so there are no low stock warnings above 0 |

The audit for this fix found three more, of the same kind:

| What a person does | What happened |
|---|---|
| Types `415e` as a cost, or `10e` as an order discount. The browser shows the text but reports the field as empty | The cost became unknown, the discount became 0 |
| Types `2e` for one line when receiving a purchase order | The line was skipped |
| Types `1.5` as a target quantity, then switches to Signed Delta | The button did nothing. The message belonged to the hidden field |

The server cannot catch this, because 0 is allowed in these fields and it cannot see how the 0 was made.

## Every number field

The rules come from the request classes in `backend/src/main/java/com/inventory/dto`. Nothing here is a new business rule.

| Form | Field | Empty | Zero | Allowed | Changed |
|---|---|---|---|---|---|
| Product | Unit Price | **Refused** | Yes | 0 or more, 2 decimals | Yes |
| Product | Cost Price | Not known | Yes. It means free, not unknown | 0 or more, 2 decimals | Yes |
| New product | Initial Quantity | No opening stock | Yes, the same | Whole, 0 or more | Yes |
| Product | Reorder Level | **Refused** | Yes | Whole, 0 or more | Yes |
| Receive Stock | Quantity | Refused | No | Whole, 1 or more | No, already right |
| Adjust Stock | Target quantity | **Refused** | Yes | Whole, 0 or more | Yes |
| Adjust Stock | Signed delta | Refused | No | Whole, plus or minus | Only when the other field was wrong |
| New purchase order | Quantity | Refused | No | Whole, 1 or more | No, already right |
| New purchase order | Unit cost | Refused | Yes | 0 or more, 2 decimals | No, already right |
| Receive a purchase order | Quantity for each line | Nothing arrived | Yes, the same | Whole, up to the open quantity | Unreadable text only |
| New order | Quantity in the cart | Jumps to 1 at once | No | Whole, 1 up to the stock | No, visible and never sent empty |
| New order | Discount | No discount | Yes, the same | 0 up to the subtotal, 2 decimals | Unreadable text and a third decimal |

The other choices that hold numbers, such as category, supplier, page size and report length, are lists. Nobody can type into them.

Reorder Level is optional for the server, which uses 10 for a new product. The form always shows a value and always required one, so an empty field is a slip and gets a message.

## Requirements

- **NF-01** An empty or blank field is never sent as 0.
- **NF-02** A required field that is empty shows a message at the field. Nothing is sent or changed.
- **NF-03** An optional field that is empty keeps its meaning from the table.
- **NF-04** A typed 0 is saved where the table allows it.
- **NF-05** Saving a change in one field changes no other number.
- **NF-06** Text that the browser cannot read as a number is refused, never treated as empty.
- **NF-07** Prices and discounts keep both decimals. A value with more than two is refused before sending, as the server would. The value counts, not its text: `1e-3` is refused, `1e2` and `5.000` are not.
- **NF-08** A wrong value in a hidden field does not block the form.
- **NF-09** After a refused or failed save the form stays open with the typed values.
- **NF-10** Labels, keyboard use, focus on the first wrong field and `aria-invalid` stay as they were.

## Design

- `emptyAsMissing` in `frontend/src/utils/numberFields.ts` turns empty text into "missing" before the number check. A required field then gives its own message, and an optional one stays missing.
- `numberFormResolver`, used by the product form, also asks the browser whether a field holds text that it cannot read (`validity.badInput`). The order discount and the purchase order dialog are not schema forms, so they ask the same question in the field itself.
- The order discount is compared with itself, rounded to two decimals. The first version looked for three digits at the end of the text. That let `1e-3` and `1.2345e1` through to the server, which refused them, and it refused the valid `5.000`. A review found it before the merge. The price fields were right already.
- Adjust Stock checks one of two shapes, chosen by its mode (`z.discriminatedUnion`). Before, one shape covered both and also checked the hidden field.
- The server is not changed. It already refuses missing required values, negative numbers and a third decimal.

### Alternatives

| Option | Why not |
|---|---|
| Text fields instead of number fields | Loses the arrow keys and the number keyboard on phones, and changes every form |
| Refuse 0 | 0 is a valid price, stock and reorder level |
| Ask "Set stock to 0?" | A new step for people who really mean 0 |

## Not included

- An upper limit for prices and quantities. That is a business decision, see BUG-004.
- Profit for products without a cost. A sale counts an unknown cost as 0, before and after this fix.
- Repairing old data. A 0 that was saved by mistake looks the same as a real 0, so only the owner can judge it. A product list sorted by price, or the inventory report, shows them.

## Tests

52 automatic tests, in `FormValidation`, `NewOrderPage`, `PurchaseOrderDetailPage` and `numberFields`. 15 of them were written before the fix and failed on the old code. 22 more check how a discount can be written. 5 of those failed before the rule was corrected.

## Results

Checked on 24 December 2026. The browser test used a disposable database with sample data, a temporary administrator and real key presses. Nothing was sent to the live website.

| Check | Before | After |
|---|---|---|
| Frontend tests | 163 passed | 215 passed |
| The first 15 new tests on the old forms | 15 failed | Passed |
| Lint, types, production build, `npm audit` | Pass, 0 findings | The same |
| Two-decimals rule on every price from 0.00 to 20,000.00 | | None wrongly refused |

### Real browser

Refused, with a message at the field. No request was sent, and the form stayed open with the other values:

| Form | Typed | Message |
|---|---|---|
| Edit product | Price empty, or three spaces | Enter a price |
| Edit product | Price `499.999` | Max 2 decimals |
| Edit product | Price `-5` | Unit price must be >= 0 |
| Edit product | Cost `415e` | Enter a number, or leave this empty |
| Edit product | Reorder level empty, `2.5` | Enter a reorder level, Enter a whole number |
| New product | All numbers empty | Enter a price, Enter a reorder level |
| New product | Quantity `-1` | Quantity must be >= 0 |
| Receive stock | Empty, `0`, `-3`, `2.5` | Quantity must be at least 1, Enter a whole number |
| Adjust stock, 375 px wide, keyboard only | Target empty, `1.5` | Enter target stock quantity, Enter a whole number |
| Adjust stock | Target `-1`, delta empty | Must be >= 0, Enter a non-zero signed delta |
| New purchase order | Quantity empty, `0`, `-1`, `1.5` | Required, Whole number ≥ 1 |
| New purchase order | Unit cost empty, `-1`, `1.234` | Required, Amount ≥ 0, max 2 decimals |
| Receive a purchase order | `2e` | Whole number, 0 or more |
| New order | Discount `10e`, `-`, `0.005` | Discount must be between …, Max 2 decimals |

Saved, and then read from the database:

| Action | In the database |
|---|---|
| Only the name changed, cost not known | Cost still not known, all other numbers the same |
| Saved cost cleared | Not known |
| Cost 0 and reorder level 0 typed | 0.00 and 0 |
| New product without cost and quantity | Cost not known, stock 0, no stock movement |
| New product, price 1,234,567.89, cost 0.01, quantity 7 | The same values, one movement of 7 |
| Receive 5 | 166 to 171, one movement |
| Delta -2, Enter pressed twice, with `1.5` left in the hidden field | 168 to 166, **one** request and one movement |
| Target 0 typed | 171 to 0, one movement |
| Delta -500 | Refused by the server, no movement, the form kept -500 |
| Purchase order with cost 0, then 2 pieces received | Saved, 129 to 131 |
| Discount 10.25, Place Order clicked twice at once | Two requests with the same repeat key, **one** order |

Closing an edit with Cancel and opening it again showed the saved values.

### Discounts written in different ways

The same keys were typed in Chromium 160, Firefox 162 and WebKit 27.2, the engine of Safari. The server column shows the same text sent straight to the server. Every refusal there saved no order and moved no stock.

| Typed | Web app | Server |
|---|---|---|
| Empty, `0`, `0.00` | No discount | No discount |
| `0.01`, `1e-2`, `10.25`, `1e2` | Accepted | Saved as 0.01, 0.01, 10.25, 100 |
| `5.000`, `1.230` | Accepted, sent as 5 and 1.23 | Refuses the longer text, accepts 5 and 1.23 |
| `0.001`, `1.234`, `1e-3`, `1.2345e1` | Max 2 decimals | Refused |
| `-1`, `1e21`, `99999999999` | Discount must be between … | Refused |
| `1e`, `1e-`, `10e`, `-` | Refused as unreadable | Never sent |

- So no amount was ever rounded without a message. The server refuses more than two decimals, before and after this fix.
- Firefox also shows spaces and letters in a number field. Both are refused there. The other two do not let them in.
- The product and Adjust Stock forms gave the same messages in all three.

**Not checked:** Safari itself on a Mac or iPhone. WebKit on Windows is its engine, not the whole browser.

## Rollback

Revert the commits of this branch. No data, setting or server change is involved, and the DEPS-002 branch does not depend on it.

## Checklist

- [x] T1 Audit every number field
- [x] T2 Failing tests
- [x] T3 Forms
- [x] T4 Full checks
- [x] T5 Real browser with a disposable database
- [x] T6 Project records
