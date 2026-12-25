# Dependency review

| | Before (2026-12-23) | After stabilization | After [DEPS-001](../../specs/deps-001-zod-4/spec.md) (2026-12-24) |
|---|---|---|---|
| `npm audit`, critical | 3 | 0 | 0 |
| `npm audit`, high | 3 | 1 | 0 |
| `npm audit`, moderate | 3 | 0 | 0 |
| **In the live app** | 1 (`zod`) | 1 (`zod`) | 0 |

The Java libraries were checked for the first time on 2026-12-24, see [Java libraries](#java-libraries). GitHub's Dependabot alerts are disabled for this repository.

`npm audit fix` without `--force` changed nothing: every fix needs a major version.

## Findings

"Dev" means it runs only on a developer's computer or in CI and never reaches visitors.

| Package | Installed | Used in | Severity | What it affects here | Action | Compatibility |
|---|---|---|---|---|---|---|
| `vite` | 5.4.21 | Dev | Critical | Local dev server and build. The worst finding needs the server open to the network, and ours is not. Several findings concern Windows, which is used here | **Upgraded to 6.4.6** | No code change. Bundle grew by 5 kB (0.3%) |
| `esbuild` | 0.21.5 | Dev | Moderate | Vite's internal compiler | **Fixed with Vite** (0.25.12) | None |
| `vitest` | 2.1.9 | Dev | Critical | Test runner. The worst finding needs Vitest UI, which is not installed | **Upgraded to 4.1.12** | No API change needed |
| `@vitest/mocker` | 2.1.9 | Dev | Moderate | Test mocks | **Fixed with Vitest** (4.1.12) | None |
| `vite-node` | 2.1.9 | Dev | Moderate | Vitest internals | **Removed by Vitest 4** | None |
| `tinypool` | 1.1.1 | Dev | Critical | Vitest worker pool. Needs attacker-controlled options | **Removed by Vitest 4** | None. Vitest 3 would have kept it |
| `jsdom` | 25.0.1 | Dev | High | Simulated browser in tests | **Upgraded to 27.4.0** | Needs Node 20.19 or newer. CI's Node 20 qualifies |
| `parse5` | 7.3.0 | Dev | High | HTML parser inside jsdom | **Fixed with jsdom** (8.1.1) | None |
| `zod` | 3.25.76 | **Production** | High | Checks form input in the visitor's own browser. The finding is memory use on very large lists | **Upgraded to 4.6.7** | Three form types and some messages. See [DEPS-001](../../specs/deps-001-zod-4/spec.md) |

`vite` is now listed in `package.json`. The build scripts always called it directly, but it was only installed because Vitest needed it.

## Java libraries

Free support for Spring Boot 3.5 ended on 30 June 2026. The installed 3.5.16 is its last free version, so library updates no longer arrive through it.

On 2026-12-24 the Java libraries were compared with the public [OSV](https://osv.dev) database. [DEPS-002](../../specs/deps-002-java-patches/spec.md) updated the ones that have a fix for Spring Boot 3.5:

| Library | Before | After | Property in `pom.xml` |
|---|---|---|---|
| Tomcat | 10.1.55 | 10.1.63 | `tomcat.version` |
| Jackson | 2.21.4 | 2.21.10 | `jackson-bom.version` |
| Commons Lang | 3.17.0 | 3.18.0 | `commons-lang3.version` |
| Log4j API | 2.24.3 | 2.25.6 | `log4j2.version` |

**On the branch of [DEPS-003](../../specs/deps-003-spring-boot-4/spec.md) the four properties are gone.** Spring Boot 4.2.1 brings newer versions, except for Jackson 2, which only the token library uses: 2.21.9 is still above the 2.21.7 that the findings need. The scan of 2026-12-26 shows 1 finding instead of 14, in the token library and without a fixed version. The rest of this section describes `main` until the merge.

**These four versions are now our responsibility.** Dependabot does not suggest updates for them. Check them every month, and delete the four properties with Spring Boot 4.

They are live since 2026-12-24.

**This does not close every finding.** 12 known problems remain: 9 need Spring Boot 4 (DEPS-003 in the [backlog](../../BACKLOG.md)), 1 has no fix yet, and 2 are in a library used only by tests. The code does not use the affected parts, as far as reading the code and local tests can show. The owner keeps the detailed assessment, because this repository is public.

**Ways to repeat this check automatically**

| Option | Cost | Note |
|---|---|---|
| Dependabot alerts | Free | A repository setting for the owner. Least work, **recommended** |
| OSV-Scanner in CI | Free | Can fail a pull request. Good second step |
| OWASP Dependency-Check | Free | Slow without a free NVD key, and more false alarms |

## Raised time limits

A first run on a cold or busy machine is slow. With the new tools, `DashboardPage` failed on 3 of 4 fresh installs because the test library stopped looking after 1 second. With the old tools, three form tests passed the 5-second limit on a first run while the backend suite was also running. The limits are therefore part of the test fix, not of the upgrade. Both limits are ceilings: a test still continues as soon as its condition is met.

| Limit | Before | After | File |
|---|---|---|---|
| Waiting for something to appear | 1 s | 5 s | `src/test/setup.ts` |
| One whole test | 5 s | 15 s | `vite.config.ts` |

## Other notices

| Notice | Severity | Where | Recommended | Risk |
|---|---|---|---|---|
| ESLint 9 is "no longer supported" since 2026-08-06 | None, no finding | Dev | ESLint 10, together with its plugins, as its own change | Medium. New rules may report old code |
| Flyway says the live MySQL 9 is newer than the 8.1 it was tested with | None, all migrations run | **Production** | Spring Boot 4 brings a version that Redgate tests with MySQL 9.4. The live server runs 9.7, so test new migrations on a copy first | Low |
| The MySQL driver of Spring Boot 4.2 names MySQL 8.4 as the oldest version. This computer and CI use 8.0 | None, all tests pass | Both | DEPS-006 in the [backlog](../../BACKLOG.md) | Medium. The local data must be moved |
| Newer minor versions of six npm packages, such as `axios` and `react-hook-form` | None | Both | Let the weekly Dependabot pull request bring them | Low |
| The bundle is larger than 500 kB | None, slower first visit | **Production** | Load the report charts only when needed | Low |
