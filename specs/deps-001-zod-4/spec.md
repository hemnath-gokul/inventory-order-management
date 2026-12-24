# Dependency upgrade: Zod 4

**ID:** DEPS-001 (audit item P6). **Created:** 2026-12-24, against `44bcd5b`. **Status:** done. Merged in [pull request 40](https://github.com/hemnath-gokul/inventory-order-management/pull/40) and live with the web app since 2026-12-24

## Problem

Zod checks what people type into the forms. The installed version has a published security finding, and no version 3 fixes it.

| | |
|---|---|
| Installed | 3.25.76, a direct dependency that ships to visitors |
| Advisory | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), CVE-2023-54404, high. Affects every version below 4.6.6 |
| Installed now | 4.6.7, the newest version on 2026-12-24 |

The advisory is about using up memory with a very long list. Here that could only freeze the visitor's own browser tab. The server does not use Zod.

## Compatibility

| Package | Installed | Works with Zod 4 |
|---|---|---|
| `@hookform/resolvers` | 7.0.22 | Yes. It accepts `^3.25.0` or `^4.0.0` |
| `react-hook-form` | 7.93.0 | Yes. It does not depend on Zod |
| React, TypeScript | 18.3.1, 5.9.3 | Yes |
| Vitest, Testing Library | 4.1.12, 16.3.3 | Yes. They do not depend on Zod |

No other package changes.

## Where Zod is used

| Form | File | Change needed |
|---|---|---|
| Sign in | `LoginPage.tsx` | None |
| Receive stock, adjust stock | `InventoryPage.tsx` | Types, issue code, messages |
| Product | `ProductsPage.tsx` | Types, messages |
| New purchase order | `NewPurchaseOrderPage.tsx` | Issue code |
| Category, supplier, customer | `CategoriesPage.tsx`, `SuppliersPage.tsx`, `CustomersPage.tsx` | None |
| User | `UsersPage.tsx` | One message |

## Breaking changes

From the official [migration guide](https://zod.dev/v4/changelog), compared with our code.

| Change in version 4 | Effect here |
|---|---|
| The input type of `z.coerce` is `unknown` | Three forms do not compile. They need one type for what is typed and one for what is sent |
| `z.ZodIssueCode` is deprecated | Replaced by `'custom'` in three places |
| Default texts changed | A decimal quantity showed `Invalid input: expected int, received number`. A very long user email showed `Too big: …` |
| `.int()` accepts safe integers only, and numbers cannot be infinite | Whole numbers beyond 9,007,199,254,740,991 and amounts like `1e999` are now refused in the form. No real price or quantity is that large |
| `z.string().email()` is deprecated | None. It still works and decides the same |
| `.format()`, `.flatten()`, `errorMap`, `invalid_type_error`, `z.record()`, `z.function()`, `.strict()`, `.merge()` | Not used |

## Requirements

- **ZD-01** `npm audit` reports no finding.
- **ZD-02** Every form accepts and refuses the same values as before, except the impossible numbers above.
- **ZD-03** Every refusal has a clear message next to its field, and nothing is sent.
- **ZD-04** Valid forms send the same data as before.
- **ZD-05** No type assertions, no new business limits, no `npm audit fix --force`.

## How it was done

1. Tests for every form, written and passing on version 3 (`4a88bd4`).
2. The version, the types and the issue code (`b648ee1`).
3. The tests were made stricter about messages. Six failed. Clear messages were added (`03407e7`): "Enter a whole number" and "Max 150 characters". The 150 is the limit the form already had.

## Results

Measured on 2026-12-24.

| Check | Before | After |
|---|---|---|
| `npm audit` | 1 high | **0** |
| Tests | 109 of 109 | **163 of 163** |
| `npm ci`, lint, TypeScript, build | Pass | Pass |
| Bundle | 1,437 kB, 424 kB compressed | 1,474 kB, 437 kB compressed |
| Values checked by both versions side by side | 846 | 12 decisions differ, all of them impossible numbers |

**In a real browser**, with a disposable database, the same script ran on the old and the new application: 47 refused entries in eight forms, and valid entries in each.

- The same entries were refused, the wrong field was marked and focused, its message was linked to it for screen readers, and nothing was sent.
- Six messages differ, all on purpose: five decimals and the long email.
- Valid forms sent the same data. No console errors.
- Also checked on the new version: sign-in errors, the Enter and Escape keys, phone width, a double click while saving, a duplicate name refused by the server, the read-only demo, and a paused database.

## Found, and not changed

Both existed before, behave the same in both versions, and are in the [backlog](../../BACKLOG.md) as BUG-005: an empty number field is read as 0.

- **Adjust stock:** clearing "New target quantity" and saving **sets the stock to 0**. The message meant for this case never appears.
- **Product:** an empty "Cost Price" is saved as 0 instead of "not known".

This change keeps existing behavior, so the fix belongs in its own change.

## Rollback

Revert the three commits and run `npm ci`. There is no data to restore. The high finding returns with version 3.

## Checklist

- [x] T1 Check the advisory, the fixed version and the compatibility
- [x] T2 Tests for every form on version 3
- [x] T3 Upgrade and types (ZD-01, ZD-05)
- [x] T4 Messages (ZD-03)
- [x] T5 Compare both versions, in code and in a browser (ZD-02, ZD-04)
- [x] T6 Full frontend checks, alone and together with BUG-003
- [x] T7 Project records
