---
trigger: always_on
description: Core architecture, security, Flyway, validation, and scope rules for the Inventory & Order Management System.
---

# Project Rules: Inventory & Order Management System

## Tech Stack
- **Backend (`/backend`):** Java 21, Spring Boot 3.x, Maven, MySQL, Spring Data JPA, Flyway, Spring Security (JWT)
- **Frontend (`/frontend`):** React (Vite)

## Architecture & Coding Rules
1. **Layering:** Follow `Controller -> Service -> Repository` strictly.
2. **DTOs Only:** Never expose JPA entities directly from controllers or in API responses; use DTOs/records for all request and response payloads.
3. **Constructor Injection:** Use constructor injection (Lombok `@RequiredArgsConstructor`); avoid field injection.
4. **Validation:** Apply Bean Validation (`@Valid` and constraint annotations) on all incoming request DTOs.
5. **Database & Flyway:** Make schema changes only by adding new versioned Flyway migration files (`V<N>__<description>.sql`). Never edit existing/applied migrations, and keep `spring.jpa.hibernate.ddl-auto=validate`.
6. **Error Handling:** Handle errors consistently through `GlobalExceptionHandler` returning `ErrorResponse` JSON.
7. **Authorization:** Enforce admin-only actions with `@PreAuthorize("hasRole('ADMIN')")`.
8. **Secrets & Logging:** Never commit or hardcode secrets, credentials, or keys in source code, and never log secrets, passwords, or JWT tokens.
9. **Testing & Verification:** Write tests covering business rules and endpoints. Keep `./mvnw clean verify` (`.\mvnw.cmd clean verify` on Windows) passing at the end of every phase.
10. **Phase Scope:** Implement only the currently requested phase; do not start work from future phases.
