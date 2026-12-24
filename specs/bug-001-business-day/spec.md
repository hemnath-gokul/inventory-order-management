# Bug fix: one business day everywhere

**ID:** BUG-001 (audit item P4, and the application half of P3)
**Created:** 2026-12-23, against `a137d0c`
**Separate from:** feature 001. No login, session or token code changes.

## Problem

The store works on Indian dates (`app.business-time-zone`, default `Asia/Kolkata`), while timestamps are stored in UTC. India is 5 hours 30 minutes ahead, so the Indian day starts at 18:30 UTC the evening before. Only the dashboard and purchase order numbers converted between the two.

Example: a sale at 02:00 on 1 December in India is stored as 30 November 20:30 UTC. The dashboard counted it on 1 December. The sales report counted it on 30 November, in the wrong month.

## What the investigation found

| Area | Before | Verdict |
|---|---|---|
| Dashboard sales | `BusinessClock` | Correct |
| Purchase order numbers | `BusinessClock.today()` | Correct |
| Sales, top product and category reports | Range starts and ends at midnight UTC | **Wrong** |
| Report default end date | `LocalDate.now()`, the server's date | **Wrong** from 00:00 to 05:30 in India |
| Day, week and month grouping | `DATE_FORMAT` on the UTC value | **Wrong** |
| CSV export | Uses the sales report | **Wrong**, same cause |
| Order numbers | `LocalDate.now()`, the server's date | **Wrong** from 00:00 to 05:30 in India |
| Order, purchase order and stock history date filters | The browser sends `2026-12-23T00:00:00` with no zone, and the API read it as UTC | **Wrong** |
| End of day in those filters | `23:59:59`, but columns keep microseconds | **Wrong** for the last second |
| Frontend default dates | The visitor's own time zone | **Wrong** outside India |
| Created and updated timestamps | The computer's time zone. Correct only because `main()` switches it to UTC | **Fragile**, the cause of the failing test |
| Sample data | Server dates, with UTC times up to 20:59 | **Wrong**, some orders fell on the next Indian day |
| Database columns | `DATETIME(6)` holding UTC | Correct, unchanged |
| `expectedDate`, sent as a plain date | No conversion | Correct |

## Requirements

- **BD-01** Every sales report range, group and default date uses the business time zone.
- **BD-02** For the same day, the dashboard and the sales report show the same completed sales.
- **BD-03** The CSV export matches the report on screen.
- **BD-04** New order numbers carry the business date.
- **BD-05** A date filter without a zone means business time. One with `Z` or an offset means that exact instant.
- **BD-06** An end-of-day filter includes the whole last second.
- **BD-07** Frontend default dates use the business time zone, wherever the visitor is.
- **BD-08** Storage stays in UTC and does not depend on the computer's time zone.
- **BD-09** Zones with daylight saving group correctly, without MySQL time zone tables.
- **BD-10** Existing order numbers and timestamps are not rewritten. There is no migration.

## Design

1. `BusinessClock` stays the only place that knows the business calendar. It gains a conversion from business time to UTC.
2. Report grouping shifts each UTC value by the zone's offset before formatting it. Java supplies the offsets, including any daylight saving change inside the range. `CONVERT_TZ` with zone names was rejected because it returns `NULL` when MySQL has no time zone tables loaded.
3. The filter fix is in the API. An older frontend still open in a browser gets correct results as soon as the API is updated.
4. JPA auditing takes the current time in UTC directly. `main()` still sets UTC as a second safeguard.

**API contract:** paths, parameters and response shapes are unchanged. The meaning of a filter without a zone changes from UTC to business time. An API client that relied on UTC should add `Z`.

## Visible effect

Past reports can move sales made between 00:00 and 05:30 in India to the next day, week or month. Totals over a long period barely change. An older order number may show a date one day before its report date. That is expected (BD-10).

## Regression tests

Midnight, month-end and year-end, each on both sides of the boundary, plus week grouping, daylight saving, CSV, filters, order numbers and frontend dates. The whole backend suite must pass with the computer set to UTC and to Asia/Kolkata.

## Not changed, on purpose

- **Displayed times** follow the visitor's own time zone. `JacksonConfig` documents this as a deliberate choice.
- **The low-stock job** runs at 02:00 UTC (07:30 in India). It does not depend on a calendar day.

## Rollback

Revert the code. No data was changed, so nothing needs restoring.
