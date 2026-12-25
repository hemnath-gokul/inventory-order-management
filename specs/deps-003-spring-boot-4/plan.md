# Plan: Spring Boot 4.2.1

**Specification:** [spec.md](spec.md). **Branch:** `chore/deps-003-spring-boot-4`, from `0b402cd`.

## Order

1. Write the missing tests on 3.5.16. They describe what must not change.
2. Upgrade, and see which of them fail.
3. Correct each failure with the smallest change. Prefer a setting over code.
4. Compare the old and the new version from outside, with the same data.
5. Rehearse the way back.

## Rules for the change

| Rule | Reason |
|---|---|
| Spring Boot chooses the versions. No pins | A pin is work for us each month |
| No compatibility modules, such as the one for Jackson 2 | They end with a later version |
| Keep today's answers with a setting where the new default differs | The web app and other users of the API rely on them |
| No switch to new features, such as API versions or null checks | SB-09 |
| No change of the database | The way back must stay simple |

## Files

| Files | Change |
|---|---|
| `backend/pom.xml` | Versions, starters, four pins and the Testcontainers version removed |
| `config/`, `exception/`, `dto/` | Names of Jackson 3 and of moved Spring classes, `@Valid` on elements |
| `service/NotificationService.java` | One line, the product is written first |
| `application.yml` | One renamed setting, two settings that keep the old behavior |
| `src/test` | New names. Three classes with 27 new tests |

## Sources

[Spring Boot 4.0 migration guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide), release notes of 4.1 and 4.2, [Spring Security 7 migration](https://docs.spring.io/spring-security/reference/migration/index.html), [Jackson 3 migration guide](https://github.com/FasterXML/jackson/blob/main/jackson3/MIGRATING_TO_JACKSON_3.md), release notes of MySQL Connector/J 26.10.

## Release, later and only with approval

An own Railway release with a fresh, tested backup, as for the releases before. Nothing else in it. Go back when memory comes close to the limit, the start takes clearly longer, one of the services no longer falls asleep, or the login limit counts wrong visitors.
