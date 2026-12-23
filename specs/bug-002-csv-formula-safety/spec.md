# Bug fix: spreadsheet-safe CSV exports

**ID:** BUG-002 (audit item P5). **Created:** 2026-12-23, against `a137d0c`

## Problem

Excel, LibreOffice and Google Sheets treat a cell starting with `=`, `+`, `-` or `@` as a formula. A product named `=HYPERLINK(...)` would run when an admin opened the export. Quoting alone does not stop this.

## What was reviewed

There are two exports, both built in `ReportService`. The frontend only downloads the file.

| Export | Typed by users | Written by the server |
|---|---|---|
| Inventory valuation | SKU, product name, category name | IDs, quantities, prices, totals |
| Sales report | Nothing | Period, counts, amounts |

## Requirements

- **CS-01** Text starting with `=`, `+`, `-`, `@`, a tab, a line break or a full-width form of those signs gets a leading apostrophe. Spaces in front do not hide it.
- **CS-02** Numbers are written as numbers. A loss stays `-30.00`.
- **CS-03** Headers, column order, quoting, line endings and encoding are unchanged.
- **CS-04** Ordinary text is unchanged, including `Basmati Rice - 5kg` and `user@example.com`.

The rule follows [OWASP's CSV injection guidance](https://owasp.org/www-community/attacks/CSV_Injection).

## Trade-offs

- A real SKU such as `-A100` is exported as `'-A100`. A script that imports the file must remove the apostrophe.
- No CSV rule is safe in every program. A computer set to use `;` as the separator can still split text that contains `;`. XLSX (roadmap 007) avoids this by storing text as text.
- Stored data is not changed. Only the exported file is.

## Rollback

Revert the code. No data changes.
