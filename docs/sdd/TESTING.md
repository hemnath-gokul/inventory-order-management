# Verification record

| Check | Baseline (`a137d0c`) | After stabilization | After 001 |
|---|---|---|---|
| Maven clean verify, UTC like CI | **Pass**: 106 of 106 | **Pass**: 162 of 162 | Not run |
| Maven clean verify, Asia/Kolkata | **Fail**: 105 of 106 (B1) | **Pass**: 162 of 162 | Not run |
| JaCoCo service lines, gate 70% | **89.15%** (937 of 1051) | **89.39%** (944 of 1056) | Not run |
| Flyway on an empty MySQL 8.0 | **Pass**: V1 to V10 | **Pass**: V1 to V10, no new migration | Not run |
| Frontend lint and TypeScript | **Pass** | **Pass** | Not run |
| Frontend tests | **Unreliable**: 76 of 77, then 77 of 77 twice (B2) | **Pass**: 83 of 83, see repeats below | Not run |
| Frontend build | **Pass**: 1,427.52 kB, 420.56 kB gzip | **Pass**: 1,432.61 kB, 422.61 kB gzip | Not run |
| Docker frontend build stage | Not run | **Pass** (`node:20-alpine`) | Not run |
| npm audit | 9 findings, 3 critical | 1 finding, high (`zod`) | Not run |
| Concurrent checkout | **Pass**, automated tests | **Pass**, automated tests | Not run |
| Browser session lifecycle | Feature does not exist | Feature does not exist | Not run |
| Migration rollback | Not run | Not needed, no migration | Not run |

Both rounds ran on 2026-12-23. The second was repeated on 2026-12-24 with the same results before committing. Setup: Windows 11, Java 21, Docker 29.10.1, disposable Testcontainers MySQL. Integration tests run through Surefire as part of `clean verify`. There is no Failsafe plugin.

## Frontend repeats

| Run | Result |
|---|---|
| Final code, full suite, 8 fresh Node 20.20 containers with 4 CPUs each, like CI | 17 of 17 runs passed, including all 8 first runs. 3 more passed on 2026-12-24 |
| Final code, full suite, local Node 24.14 | 3 of 3 passed |
| Computer set to Asia/Kolkata, America/Los_Angeles and UTC | Passed in each |
| `ReorderSuggestionsPage` alone, Node 20 | 20 of 20 passed |
| `ReorderSuggestionsPage`, 32 runs on an overloaded machine | The race appeared 4 times in the old test and 0 times in the fixed one. Both also had plain time-outs from the overload |

## Commits checked on their own

| Commit | Check | Result |
|---|---|---|
| Business-day fix | Maven clean verify, Asia/Kolkata | 140 of 140 passed. The other 22 tests arrive with the CSV fix |
| Reorder test fix, with the old tools | Lint, types, build, full suite twice on 3 fresh Node 20 installs | All passed, 83 of 83 each time |

An earlier version of the second commit kept the old 5-second test limit. Three form tests timed out on its first run while the backend suite was also running, so the raised limits moved into that commit.

## Problems and root causes

**B1. `ReportIntegrationTest` failed in Indian time. Fixed.** JPA filled in "created at" using the computer's time zone. `main()` hides that by switching to UTC, but tests do not run `main()`. After 18:30 in India, a new order looked like tomorrow's. JPA now asks for UTC directly. The test also uses a fixed business date, so it cannot fail around midnight. UTC was **not** forced on the test run.

**B2. `ReorderSuggestionsPage` had a race. Fixed.** The page draws the rows, then selects them in a later step. The test read the total in between. It now waits for the total.

**B3. `DashboardPage` gave up too early. Fixed.** Found while testing the upgraded tools: it failed on 3 of 4 fresh installs, because the test library stops looking after 1 second. The ceiling is now 5 seconds. No fixed delay was added.

## Proof that the new tests catch the bugs

Before the fix, all 12 boundary tests in `BusinessDayIntegrationTest` failed in Asia/Kolkata, and the CSV safety test failed in both time zones. A 13th boundary test, for daylight saving, was written with the fix.

## BUG-005

Checked on 2026-12-24. The browser results are in the [specification](../../specs/bug-005-empty-numbers/spec.md#results).

| Check | Before (`6567d4e`) | After |
|---|---|---|
| Frontend tests | 163 of 163 | **Pass**: 215 of 215 |
| The first 15 new tests on the old forms | 15 of 15 failed, as expected | Pass |
| 22 ways to write a discount, before the rule was corrected | 5 of 22 failed, as expected | Pass |
| Product, stock and order forms in Chromium, Firefox and WebKit | | **Pass** |
| Lint, types, production build, `npm audit` | Pass, 0 findings | **Pass**, 0 findings |

## BUG-006

Checked on 2026-12-25. The browser results are in the [specification](../../specs/bug-006-cart-quantity/spec.md#results).

| Check | Before (`915b203`) | After |
|---|---|---|
| Frontend tests | 215 of 215 | **Pass**: 252 of 252 |
| The first 23 new tests on the old page | 17 of 23 failed, as expected | Pass |
| The 13 tests for products that are not on the screen | 11 of 13 failed before the correction | Pass |
| Cart in Chromium, Firefox and WebKit | | **Pass**: 78 of 78 checks, and 33 of 33 for products that are not on the screen |
| Lint, types, production build, `npm audit` | Pass, 0 findings | **Pass**, 0 findings |

## Phase 6

BUG-003, checked on 2026-12-24. The Zod upgrade has its own record in its specification.

| Check | Before (`44bcd5b`) | After (`3068302`) |
|---|---|---|
| Maven clean verify, UTC | **Pass**: 168 of 168 | **Pass**: 253 of 253 |
| Maven clean verify, Asia/Kolkata | Not repeated | **Pass**: 253 of 253 |
| JaCoCo service lines, gate 70% | 89.90% (961 of 1069) | **89.93%** (965 of 1073) |
| JaCoCo error handling lines | 77.91% (67 of 86) | **97.74%** (130 of 133) |
| JaCoCo all lines | 90.57% (1824 of 2014) | **91.67%** (1916 of 2090) |
| 95 requests to a real server that answer 500 | 49 | 0 |
| Together with the Zod upgrade, in a separate checkout, UTC | Not applicable | **Pass**: 253 backend tests |

## BUG-004

Checked on 2026-12-25. The boundary matrix is in the [specification](../../specs/bug-004-limits/spec.md#boundary-matrix).

| Check | Before (`915b203`) | After |
|---|---|---|
| Maven clean verify, UTC and Asia/Kolkata | 264 of 264 | **Pass**: 365 of 365 in both |
| JaCoCo service lines, gate 70% | 89.93% (965 of 1073) | **90.13%** (977 of 1084) |
| JaCoCo error handling lines | 97.74% (130 of 133) | 97.20% (139 of 143) |
| JaCoCo all lines | 91.67% (1916 of 2090) | **91.81%** (1950 of 2124) |
| Frontend tests | 215 of 215 | **Pass**: 226 of 226 |
| Together with BUG-006, in a separate checkout | Not applicable | **Pass**: 263 frontend tests, the same backend |

## DEPS-002

Checked on 2026-12-24. The comparison of the old and new release is in the [specification](../../specs/deps-002-java-patches/spec.md#results).

| Check | Before (`6567d4e`) | After (`7024b9d`) |
|---|---|---|
| Maven clean verify, UTC and Asia/Kolkata | 253 of 253 | **Pass**: 264 of 264 in both |
| JaCoCo service, error handling and all lines | 89.93%, 97.74%, 91.67% | The same |
| Frontend tests, lint, types, build, `npm audit` | 163 of 163, 0 findings | The same |
| Together with BUG-005, on the merged `main` (`a7f27d0`) | Not applicable | **Pass**: 264 backend and 215 frontend tests, the same coverage |
| OSV findings in the Java libraries | 35 | 14, none in the updated libraries |
| Production image with 500 MB: start, load, database stop, sleep and wake | Pass | **Pass**, the same memory |

## DEPS-003

Checked on 2026-12-26. The comparison of both versions is in the [specification](../../specs/deps-003-spring-boot-4/spec.md#results).

| Check | Before (`0b402cd` with the 26 new tests) | After |
|---|---|---|
| Maven clean verify, UTC, MySQL 8.0 | 423 of 423 | **Pass**: 423 of 423 |
| Maven clean verify, Asia/Kolkata, and UTC with MySQL 9.7.4 | Not repeated | **Pass**: 423 of 423 in both |
| The test for the headers of the proxy, added last | Describes the new behavior | **Pass**. The total is 424 |
| JaCoCo service lines, gate 70% | 91.85% (1003 of 1092) | **91.86%** (1004 of 1093) |
| JaCoCo error handling lines | 97.20% | 97.22% (140 of 144) |
| JaCoCo all lines | 93.01% (1997 of 2147) | 93.02% (1999 of 2149) |
| The new tests on 4.2.1 before the corrections | | 3 kinds failed, as expected: notice, health answer, text after JSON |
| Frontend tests, lint, types, build, `npm audit` | 275 of 275, 0 findings | The same |
| OSV and GitHub findings in the Java libraries | 14 | 1 |

## Phase 7: sessions

Checked on 2026-12-27, on an isolated copy with HTTPS, an empty MySQL 9.7.4 and a stand-in for Vercel that can lose answers. Installed Chrome 159 and Edge 159, access token shortened to 35 seconds. Firefox and WebKit followed with the [new design](#the-whole-stack-together). **Not checked yet: a real phone (T039) and the real way through Vercel (T040).**

| Case | Evidence | Result |
|---|---|---|
| AC01 Sign in | Chrome, Edge: both cookies `HttpOnly`, `Secure`, `Strict`, no token readable for scripts, none in the log | **Pass** |
| AC02 Resume | Chrome, Edge: reload. Server tests with a movable clock | **Pass** |
| AC03 No double order | Chrome, Edge: order after the token ran out, one order in the database. Web test: same key after a 401 | **Pass** |
| AC04 Sign out | Chrome, Edge: both tabs, and a copied access token gets 401 at once | **Pass** |
| AC05, AC11 Password, reset, disabled | Server tests, two browsers and a script | **Pass** |
| AC06 Competing requests | Two tabs at once in Chrome and Edge. Server: 10 renewals at once, 20 rounds, on 8.0 and 9.7.4 | **Pass** |
| AC07, AC13 Demo | Chrome, Edge: no session. Server test: own lifetime, no cookie | **Pass** |
| AC08 CSRF and Origin | Chrome, Edge: a form of another website gets 403. Server tests for each route | **Pass** |
| AC09 Failures | Chrome, Edge: lost answer, no answer (5 s), reload during a renewal, sign-out without network | **Pass** |
| AC10 Lifetime | Server tests: 15 minutes, 24 hours, 7 days, to the second | **Pass** |
| AC12 Another person | Chrome, Edge: the second tab follows. Web test: nothing is repeated | **Pass** |
| AC14 Outage | Server test: 503. Web test: no sign-out | **Pass** |
| AC15 Mixed versions | Web tests for 404. Server switched off: `/csrf` 404, sign-in as before | **Pass** |
| AC16 Visitor's address | Server tests for each row of the table, two visitors with separate limits | **Pass**, isolated |
| Idle | Two open tabs, 8 seconds, no request | **Pass** |

**Ways back**, same database: switched off, an ended session stays refused (401). The older server version runs on the tables of V11, but accepts the token of an ended session (200) until `JWT_SECRET` is changed (401). So going back to an older version needs a new secret.

**Cost of the session check:** 500 requests to `/api/auth/me`, median 11.8 ms with sessions and 12.7 ms without. No measurable difference.

**Found by the real browsers:** Spring Security removed the CSRF cookie at every ordinary request. The app recovered with two more requests each time. Corrected in step 7.2, with a test.

## Running the backend tests in another time zone

```powershell
$env:JAVA_TOOL_OPTIONS = "-Duser.timezone=UTC"; .\mvnw clean verify; Remove-Item Env:JAVA_TOOL_OPTIONS
```

When starting two runs side by side, leave about 20 seconds between them. Started together, one failed to find Docker.

Append command, commit, date, result and sanitized evidence per run. Record skipped checks separately.

## Phase 8: redesign

Checked on 2026-12-27 in the installed Chrome 159, against a throwaway server and database with the sample data.

| Check | Result |
|---|---|
| Web tests | 275 before Phase 7, 434 now. All pass |
| Types, lint (also: no color code outside the theme) | **Pass** |
| 38 views, 11 widths from 320 to 1920 pixels, light | **Pass** after 5 corrections. 320 pixels is the same as 400% zoom at 1280 |
| 38 views at 390, 768 and 1366 pixels, dark | **Pass** |
| Error, empty and loading states, light and dark | **Pass** |
| 11 pages with only the keyboard | **Pass** after a correction: the outline was missing on buttons and menu entries |
| 5 windows: focus stays inside, Escape closes, focus returns. The menu of the person closes with Tab, as menus do | **Pass** |
| Theme: device first, choice survives a reload, no white flash, the invoice prints light from a dark page | **Pass** |
| Script for the first visit, compressed | 439 kB before, 242 kB now |
| Requests to other sites | None. Before: Google Fonts |

The views were measured by an own script: contrast of all texts, names, size of touch targets, headings, references between elements and overflow. It is not a replacement for axe or for a person.

### The whole stack together

All open branches, 55 to 72, merged on one computer. No conflict.

| Check | Result |
|---|---|
| Server tests on MySQL 8.0, business time zone of India | 545, **all pass**. Lines covered: 92.7% of the services, 94% of everything |
| The same on MySQL 9.7, computer in UTC | 545, **all pass** |
| Sessions with the new design: the 13 cases of step 7.5 in Chrome 159, Edge 159, Firefox 150 and WebKit 26.4 | **52 of 52** |
| 38 views at 390 and 1366 pixels, and all pages with the keyboard, in Firefox and WebKit | **Pass** after a correction: two buttons had the font of the browser |
| Way back: the server version that is live, on a database with V11 and V12 | **Pass**. Sign-in, orders, and six equal orders at once give one order |
| Way back: sessions on, then off | **Pass**. An ended session stays ended |

WebKit for Windows draws every weight of the font as normal, so titles look thin there. Look at them on a real iPhone. It also reports `SameSite` wrongly, so the header of the server was checked instead.

**After `main` was merged into the redesign, 2026-12-28:**

| Check | Result |
|---|---|
| Sign-in, reload, sign-out, roles, lost order answer, search fields, 375 pixels, on the server version that is live, in Chrome, Firefox and WebKit | **Pass** |
| axe (WCAG 2.2 A and AA, good practice), 78 states: all pages, light and dark, 375 and 1366 pixels | One empty table heading, corrected. One open finding for voice control, UI-003 |

**On the live website, 2026-12-28, only with the read-only demo:** 12 pages, menu, reports, notifications, search, filters, pages of a list, loading, empty and error state, both themes, sign-out. Chrome at 1366 and 375 pixels, WebKit with the size of an iPhone 13. **Pass**, no failed request.

**Real phone, 2026-12-28:** the owner opened the live website on an iPhone and found the design good.

**Not checked yet:** a screen reader (UI-004), and people who did not build it.
