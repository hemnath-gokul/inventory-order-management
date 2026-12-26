# Dependency upgrade: Spring Boot 3.5.16 to 4.2.1

**ID:** DEPS-003. **Created:** 2026-12-25. **Approved:** 2026-12-26, first the development, then merge and release. **Status:** done, live since 2026-12-26 with [pull request 49](https://github.com/hemnath-gokul/inventory-order-management/pull/49).

[Plan](plan.md) · [Tasks](tasks.md)

## Why

Free fixes for Spring Boot 3.5 ended on 30 June 2026. Four libraries were pinned by hand to get security fixes ([DEPS-002](../deps-002-java-patches/spec.md)). New security code for Feature 001 should not be written on the old version and converted later.

## Requirements

- **SB-01** All answers of the API stay the same: success, errors and the API description. Every difference is written down.
- **SB-02** All tests pass in UTC and in Asia/Kolkata. The coverage gate stays. No test is removed or weakened.
- **SB-03** Simultaneous orders and stock changes keep their results: no oversell, no lost update, one open notice for each product.
- **SB-04** No migration. The old version can start again on the same database.
- **SB-05** A token issued before the upgrade works after it, and also after going back.
- **SB-06** The server stays under 500 MB and starts about as fast as before.
- **SB-07** The server still falls asleep: a quiet server keeps no database connection busy.
- **SB-08** No new known vulnerability that this application can reach.
- **SB-09** Nothing else in the same pull request: no feature, no other upgrade.

## Versions

Checked on 2026-12-26 on Maven Central and in the release list of the Spring project. Both name 4.2.1 as the newest finished version. Free fixes for 4.2 end on 2027-12-31.

| Library | Before | After | Managed by |
|---|---|---|---|
| **Spring Boot** | 3.5.16 | **4.2.1** | `pom.xml` |
| Java | 21 | 21 | No change |
| Spring Framework | 6.2.19 | 7.1.1 | Boot |
| Spring Security | 6.5.11 | 7.2.1 | Boot |
| Spring Data JPA | 3.5.13 | 4.2.1 | Boot |
| Hibernate | 6.6.53 | 7.4.18 | Boot |
| Hibernate Validator | 8.0.3 | 9.1.6 | Boot |
| Tomcat | 10.1.63, pinned | 11.0.30 | Boot, pin removed |
| Jackson | 2.21.10, pinned | 3.1.9, and 2.21.9 only for the token library | Boot, pin removed |
| Commons Lang, Log4j API | 3.18.0 and 2.25.6, pinned | 3.21.0 and 2.26.1 | Boot, pins removed |
| MySQL driver | 9.7.0 | 26.10.0, a new way of counting | Boot |
| HikariCP | 6.3.3 | 7.1.0 | Boot |
| Flyway | 11.7.2 | 12.11.0 | Boot |
| Logback | 1.5.34 | 1.6.8 | Boot |
| springdoc | 2.10.2 | 3.3.1 | `pom.xml` |
| JUnit, Mockito | 5.12.2, 5.17.0 | 6.1.3, 5.24.0 | Boot |
| Testcontainers | 1.21.4, pinned | 2.0.5 | Boot, pin removed |
| jjwt | 0.13.0 | 0.13.0, still the newest | `pom.xml` |

Only three versions are left in `pom.xml`: springdoc, jjwt and JaCoCo. Spring Boot does not manage them.

## What broke, and the correction

| Area | Change in the new versions | Correction |
|---|---|---|
| Maven | Starters are split and renamed | `starter-webmvc`, `starter-flyway`, test starters for MVC, security and JPA, `testcontainers-mysql`, `testcontainers-junit-jupiter` |
| Jackson 3 | New package `tools.jackson`, new class names | Both serializers, `JacksonConfig` and `GlobalExceptionHandler` use the new names. The build stops if one is forgotten, so the rule that hides cost prices cannot disappear silently |
| Errors | A number that is too large arrives as another class | Own rule in `GlobalExceptionHandler`, so the message still names the field |
| Jackson 3 | Text after the JSON is refused | `fail-on-trailing-tokens: false`, as before |
| Spring Boot 4 | The public health answer gets a `groups` field and two more addresses | `probes.enabled: false`. Nothing here uses them |
| Spring Boot 4.2 | `server.forward-headers-strategy` is deprecated | `server.request.header.forwarded.strategy: framework` |
| Validation 9 | `@Valid` on a whole list is deprecated | Moved to the elements of three lists. Same messages, same positions |
| **Spring Data 4 and Hibernate 7** | **Several stock changes at the same moment tried to create the same low-stock notice** | See below |

The security rules, the SQL queries, the migrations, the Dockerfile, the workflows and the web app are unchanged.

### The low-stock notice

Before it creates a notice, the server asks whether an open one exists. The old version of that question also read the `products` table, so Hibernate wrote the changed product first. A late request met a version conflict there and stopped with a normal 409. The new version only reads `notifications`. The product was not written yet, several requests continued, and the database refused the second notice as a duplicate. No wrong data was saved, because a unique rule in the database protects it.

`NotificationService` now writes the product before it asks. `LowStockNoticeConcurrencyTest` sends 20 changes at the same moment, 20 times. It passed on 3.5.16, failed on 4.2.1 in the first round, and passes with the correction. No other check before a write depends on this order.

BUG-007 is a different problem and stays separate.

## Differences that remain

| Difference | Effect |
|---|---|
| The names in the detailed health answer for signed-in people have another order, and `ssl` has one more list | None. The public answer is `{"status":"UP"}` as before |
| Another order of the links in `/actuator` | None |
| Only the `X-Forwarded-*` headers of the proxy are read. `Forwarded` and `X-Forwarded-Prefix` are ignored | None expected. Railway does not document either of them. Covered by a test |
| An IPv6 address is stored with brackets for the login limit | A running count starts again once after the release |
| Database errors are logged by `org.hibernate.orm.jdbc.error` as a warning, before by `SqlExceptionHelper` as an error | A search in the logs needs the new name |

## Results

Computer, disposable databases, old and new version with the same data. The container has 500 MB and 1 processor, like Railway.

### Tests

| Check | 3.5.16 | 4.2.1 |
|---|---|---|
| Backend tests, UTC, MySQL 8.0 | 423 of 423 | 423 of 423 |
| Backend tests, Asia/Kolkata, MySQL 8.0 | Not repeated | 423 of 423 |
| Backend tests, UTC, MySQL 9.7.4 like the live server | Not repeated | 423 of 423 |
| Lines of the services, gate 70% | 91.85% | 91.86% |
| Error handling, all lines, branches | 97.20%, 93.01%, 77.30% | 97.22%, 93.02%, 77.37% |

The web app did not change: 275 of 275 tests, lint, types, production build and `npm audit` without a finding.

26 of the 423 backend tests are new and were written on 3.5.16 first. One more, for the headers of the proxy, describes the new behavior, so the total is 424. No test was removed, disabled or skipped.

### Same answers

| Check | Result |
|---|---|
| 672 requests: every address as administrator, employee, demo and without sign-in, CORS, headers, orders, purchase orders, odd JSON | Same status and same body, except the first two rows of the table above |
| 95 wrong requests | No difference |
| 46 requests of the Postman collection | No difference |
| API description, 95,057 characters | Identical |
| Database after all writes | Identical, except times and random test names |
| Profit in the dashboard, sales report, CSV, products and categories | Identical, before and after new sales |
| Web app in Chromium | 73 page views as administrator, employee and demo, also at phone width: the same text. The cart passes 27 of 27 checks on 4.2.1 |

Where rows have the same value, such as two products with no stock, their order can change between two requests. Both versions do that, see BUG-009 in the [backlog](../../BACKLOG.md).

### Speed and memory

| Check | 3.5.16 | 4.2.1 |
|---|---|---|
| Start, 5 times in turn, median and range | 6.8 s (6.4 to 7.3) | 6.1 s (5.7 to 7.6) |
| Start without the class archive, 3 times | 8.5 to 10.6 s | 8.6 to 9.8 s |
| Memory after the start, median | 260 MB | 241 MB |
| Highest memory under load, 3 runs | 287, 289, 286 MB | 282, 281, 282 MB |
| Reads for each second, 8 at a time, 3 runs | 131, 121, 139 | 140, 132, 134 |
| Reads, median and 95% | 89 and 98 ms | 89 and 97 ms |
| New order, median of 3 runs | 26.2, 25.1, 25.7 ms | 25.8, 26.5, 29.1 ms |
| Database queries of 17 usual requests | | The same number for each |
| 7 minutes of mixed requests | 37,015, no server error, memory flat | 36,308, no server error, memory flat |
| Image | 543 MB | 563 MB |

The differences are inside the normal variation. The upgrade is not faster and not slower.

### Problems and recovery

Both versions gave the same result in each case.

| Case | Result |
|---|---|
| 30 orders at once for a stock of 10 | 10 saved, 20 refused, stock 0, one notice |
| The same order 20 times at once | One order, stock taken once |
| 20 orders with two products in opposite order | All saved, no deadlock |
| 40 wrong sign-ins at once | All refused, server stays healthy |
| Database stops | 503 with a clear message, no restart, answers again by itself |
| Backend starts before the database | Waits, then ready about 10 s after the database |
| Stopped during orders | Every confirmed order is saved, none is half written |
| Killed | Ready again after about 10 s |
| Quiet for 50 s | Database connections are closed |

### Going back

Old, new, old, new and old again on one database, with new sales in each step.

| Check | Result |
|---|---|
| Structure and migration history | Identical, version 10 |
| Tables changed by a start alone | Only `users`, because the demo account is renewed at every start, as before |
| Tokens | Every version accepts the tokens of the versions before it |
| 15 lists and reports | Identical after each change of version |
| A repeated order of the version before | Recognized, no second order |
| A restored backup of the live database, isolated | Old, new and old start on it. No other table changes, no error |

**Going back needs only the old application.** The database does not have to be restored. This stays true only until Feature 001 adds tables.

### Known vulnerabilities

OSV and the GitHub Advisory Database gave the same answer on 2026-12-26.

| | 3.5.16 | 4.2.1 |
|---|---|---|
| Libraries, of them in the application | 138, 96 | 169, 116 |
| Findings (advisories) | 14 (12) | **1** |

The one that remains is in the token library `jjwt` and has no fixed version. It needs encrypted tokens, which this application does not use. Nothing is suppressed. Not scanned: the operating system in the image. The detailed assessment is private.

## Live results

Released on 2026-12-26. "Before" is the old version on the live server, measured in the hours before the release. Single measurements, so small differences mean nothing.

| Check | Before, 3.5.16 | Live, 4.2.1 |
|---|---|---|
| Requests during the deployment | | 254 of 254 answered, one each second |
| Start of the application | 9 to 27 s | 13.8 s |
| Memory of the backend, same reading load | 439 MB | 462 MB at most |
| Memory of MySQL, same reading load | 257 MB | 257 MB |
| Both asleep after the last use | 7 to 15 minutes | About 6 minutes |
| First answer after sleeping | 13.9 to 28.0 s | 16.7 s |
| A session from before the sleep | Still valid | Still valid |
| Address of the visitor, for the sign-in limit | Correct | Correct |
| 1,459 records and reports, profit figures | | Identical |
| 23 wrong or forbidden requests | | Identical answers |
| Checksums of the 14 tables | | 13 the same. `users` differs only in the demo account, which is renewed at every start |

Railway gives each service 1,000 MB during the trial and 500 MB on the Free plan. The Java heap follows the limit, so measure again after the trial ends.

**Not checked live:** signing in as an employee or administrator. Both were checked on an isolated copy of the newest backup: an employee sees none of the 133 purchase amounts, an administrator sees all.

## Limits

- **Before the release** Railway was not used. What only Railway can show is now in [Live results](#live-results).
- **MySQL 8.0.** The release notes of the new driver name MySQL 8.4 and later, another page of its maker says 8.0. All tests pass with 8.0, which this computer and CI use. The live server runs 9.7. See DEPS-006 in the [backlog](../../BACKLOG.md).
- **Flyway** is tested by its makers up to MySQL 9.4 and still says so in the log. All ten migrations run on 9.7.4.
- Firefox and WebKit were not repeated. The web app did not change and receives the same answers.

## Rollback

Deploy `0b402cd` again, see [Going back](#going-back). In Git, revert the one merge commit.
