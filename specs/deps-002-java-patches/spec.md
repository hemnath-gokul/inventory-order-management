# Dependency update: Java security patches

**ID:** DEPS-002. **Created:** 2026-12-24, against `6567d4e`. **Status:** done. Merged in [pull request 41](https://github.com/hemnath-gokul/inventory-order-management/pull/41) and live since 2026-12-24. [DEPS-003](../deps-003-spring-boot-4/spec.md) deletes the four version properties

## Problem

Four Java libraries in the backend have published security findings that newer versions fix. All four arrive through other libraries, and Spring Boot normally chooses their versions. The installed Spring Boot 3.5.16 of 25 June 2026 is the last free 3.5 version, so these updates no longer arrive by themselves.

| Source | Checked on 2026-12-24 |
|---|---|
| [Maven Central](https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-starter-parent/) | 3.5.16 is the newest 3.5 version |
| [Support dates](https://endoflife.date/spring-boot) | Free support for 3.5 ended on 30 June 2026 |

So a Spring Boot maintenance release cannot solve this. The next free versions are 4.0 to 4.2, a major upgrade planned as DEPS-003.

## Versions

| Library | Used for | Comes from | Before | After | Why this version |
|---|---|---|---|---|---|
| Tomcat (`tomcat-embed-core`, `-el`, `-websocket`) | The web server | `spring-boot-starter-web`, `-validation` | 10.1.55 | **10.1.63** | The newest 10.1. Tomcat's [security page](https://tomcat.apache.org/security-10.html) lists fixes in almost every version up to it |
| Jackson (7 modules) | Reads and writes JSON | `spring-boot-starter-json`, `jjwt-jackson`, springdoc | 2.21.4 | **2.21.10** | The newest 2.21. The findings need 2.21.7, and [2.21.10](https://github.com/FasterXML/jackson-core/blob/2.21/release-notes/VERSION-2.x) names one more |
| Commons Lang | Used by the Swagger library | springdoc | 3.17.0 | **3.18.0** | The first fixed version. No newer one is needed |
| Log4j API (`log4j-api`, `log4j-to-slf4j`) | Passes log messages to Logback. Log4j itself is not installed | `spring-boot-starter-logging` | 2.24.3 | **2.25.6** | The fix is in 2.25.5. 2.25.6 is what Spring Boot 4.0 and 4.1 use |

`jackson-annotations` stays at 2.21, because Jackson publishes it only once for each minor version.

### Advisories closed

| Library | Advisories |
|---|---|
| Tomcat | [GHSA-hjgg-fgrg-v37h](https://github.com/advisories/GHSA-hjgg-fgrg-v37h) needs at least 10.1.62. Seven more need 10.1.56 to 10.1.59 |
| Jackson | [GHSA-p6pp-m3f8-5c89](https://github.com/advisories/GHSA-p6pp-m3f8-5c89), [GHSA-cxp5-3px4-pw24](https://github.com/advisories/GHSA-cxp5-3px4-pw24) and [GHSA-wv8q-qhhj-9h54](https://github.com/advisories/GHSA-wv8q-qhhj-9h54) need at least 2.21.7. Eight more need 2.21.5 to 2.21.7 |
| Commons Lang | [GHSA-j288-q9x7-2f5v](https://github.com/advisories/GHSA-j288-q9x7-2f5v), fixed in 3.18.0 |
| Log4j API | [GHSA-qv9r-c865-cp47](https://github.com/advisories/GHSA-qv9r-c865-cp47), fixed in 2.25.5 |

An advisory describes a library, not this application. The owner keeps the assessment for this application, because the repository is public.

## Design

Four version properties in `backend/pom.xml`. This is the way [Spring Boot documents](https://docs.spring.io/spring-boot/3.5/maven-plugin/using.html) to change a managed version. It also warns that Spring tests each release with its own set of versions, so the old and new release were compared below:

```xml
<tomcat.version>10.1.63</tomcat.version>
<jackson-bom.version>2.21.10</jackson-bom.version>
<commons-lang3.version>3.18.0</commons-lang3.version>
<log4j2.version>2.25.6</log4j2.version>
```

- One property moves the whole family, so the modules of Tomcat and of Jackson cannot get mixed versions.
- No dependency is added, and no version is set on a single dependency.
- **Delete the four lines with Spring Boot 4.** Otherwise they would hold back its newer versions. A comment in `pom.xml` says so.
- Dependabot does not suggest updates for these lines, because no dependency in `pom.xml` names them. Check them by hand until Spring Boot 4.

### Alternatives

| Option | Why not |
|---|---|
| Wait for Spring Boot 3.5.17 | Free support has ended |
| Spring Boot 4 now | A major upgrade with its own specification |
| Jackson 2.22, Log4j 2.26, newest Commons Lang | A larger step than the findings need |
| Remove springdoc to drop Commons Lang | Swagger is used in development |

## Behavior that changes

From the release notes, compared with what this application uses.

| Change | Effect here |
|---|---|
| Tomcat answers 414 instead of 400 when an address is longer than 8 kB | None for the web app. Its addresses are short |
| Tomcat refuses HTTP/1.0 requests with `Transfer-Encoding` | None. Browsers and proxies do not send them |
| Jackson applies its size limits in more places | None. No request comes near them |

## Requirements

- **DP-01** The two public databases, OSV and GitHub, report no finding for the four libraries.
- **DP-02** Only these four families change. All other versions stay the same.
- **DP-03** Every address gives the same status, headers and data as before, for valid and for wrong requests.
- **DP-04** Money keeps every digit, and dates do not shift.
- **DP-05** Sign-in, roles, the read-only demo, repeated orders and stock rules work as before.
- **DP-06** The Docker image builds and fits in 500 MB, with memory close to before.
- **DP-07** The backend starts before MySQL, sleeps and wakes as before.
- **DP-08** Java 21, all database migrations and all settings stay unchanged.

## Not included

- Findings that only Spring Boot 4 fixes. They belong to DEPS-003.
- Findings without any fixed version yet.
- Libraries used only by tests, such as `commons-compress` inside Testcontainers. They are not part of the application.
- New limits, new features, database changes and the deployment.

## Regression tests

| Test | Covers |
|---|---|
| `JacksonConfigTest`, 11 new cases | DP-04. They passed with the old versions first |
| The existing 253 tests | DP-03, DP-05, migrations on an empty MySQL 8.0 |
| Old and new release side by side, with the same requests | DP-03 to DP-05 |
| Rehearsal with the production settings and disposable data | DP-06, DP-07 |

## Results

Checked on 24 December 2026, on a laptop, with disposable databases and temporary passwords. Nothing was sent to the live website.

### Automatic checks

| Check | Before | After |
|---|---|---|
| Backend tests, `clean verify` in UTC and in Asia/Kolkata | 253 passed | 264 passed in both. The 11 more are the new JSON tests |
| Line coverage: services, error handling, everything | 89.93%, 97.74%, 91.67% | The same |
| Frontend tests, lint, types, build, `npm audit` | 163 passed, 0 findings | The same |
| Libraries with a changed version | | 13: seven Jackson, three Tomcat, two Log4j API, Commons Lang. None added or removed |
| Findings in OSV, for 138 libraries including the test ones | 35 | 14. None in the four families |

The 14 remaining findings are 12 advisories: Spring Framework, Spring Boot and Spring Security need Spring Boot 4 (DEPS-003), jjwt has no fixed version yet, and `commons-compress` is used only by tests. OSV compares version numbers. It cannot find an unpublished problem, and it does not know which parts of a library this application uses.

### Old and new release side by side

Both were built as the production Docker image and ran with the production settings, on MySQL 9 with the start options used on Railway.

| Check | Result |
|---|---|
| 356 recorded answers: the 36 Postman requests, every readable address for five kinds of visitor, forbidden changes, money, dates, CSV files, orders, stock, purchase orders, CORS and login limits | The same status, headers and data. Only the free disk space in the health details differs |
| The same order sent twice | One order, stock moved once |
| 20 orders for one product at the same time | All 20 saved, the stock is right |
| 95 wrong requests from [BUG-003](../bug-003-http-errors/spec.md) | The same, and no stored data changed. The methods in a 405 message come in another order after every start, also with the old version |
| Errors in the log | 0 in both |

### Rehearsal with 500 MB and one processor for each container

| Check | Old | New |
|---|---|---|
| Backend started 15 seconds before MySQL | Waits, ready 13.4 s after MySQL starts, no restart | 14.1 s, no restart |
| Ready after both were stopped and started again | 6.1 s | 5.9 s |
| Backend memory after the start, under load | 263, 288 MiB | 263, 288 MiB |
| MySQL memory after the start, under load | 200, 210 MiB | 200, 210 MiB |
| 20 seconds of load with 10 readers | 2,516 answers, median 95 ms | 2,545 answers, median 94 ms |
| Database migrations | 10 of 10 | 10 of 10 |

With the new version, a sign-in while MySQL was stopped got a clear 503 after 30 seconds, and worked again as soon as MySQL was back.

**Not checked:** the real Railway sleep and wake, which only a deployment can show, and MySQL's own memory over several days.

## Rollback

Delete the four lines in `backend/pom.xml` and build again. There is no data or setting to restore. The findings return with the old versions.

## Checklist

- [x] T1 Check versions and advisories at their sources
- [x] T2 JSON tests on the old versions (DP-04)
- [x] T3 Version properties (DP-01, DP-02)
- [x] T4 Full tests in UTC and Asia/Kolkata
- [x] T5 Compare old and new release (DP-03 to DP-05)
- [x] T6 Rehearse the release (DP-06, DP-07)
- [x] T7 Project records
