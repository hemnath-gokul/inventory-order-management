# Contributing

Thanks for your interest in improving StockLedger. This guide covers the conventions the codebase follows.

## Tech Stack
- **Backend (`/backend`):** Java 21, Spring Boot 3.x, Maven, MySQL 8, Spring Data JPA, Flyway, Spring Security (JWT)
- **Frontend (`/frontend`):** React 18 + TypeScript (Vite)

## Architecture & Coding Rules
1. **Layering:** Follow `Controller -> Service -> Repository` strictly.
2. **DTOs only:** Never expose JPA entities from controllers or in API responses; use DTOs/records for all request and response payloads.
3. **Constructor injection:** Use constructor injection (Lombok `@RequiredArgsConstructor`); avoid field injection.
4. **Validation:** Apply Bean Validation (`@Valid` and constraint annotations) on all incoming request DTOs.
5. **Database & Flyway:** Change the schema only by adding a new versioned migration (`V<N>__<description>.sql`). Never edit an applied migration, and keep `spring.jpa.hibernate.ddl-auto=validate`.
6. **Error handling:** Handle errors through `GlobalExceptionHandler`, returning `ErrorResponse` JSON.
7. **Authorization:** Enforce admin-only actions with `@PreAuthorize("hasRole('ADMIN')")`.
8. **Secrets & logging:** Never commit or hardcode secrets, credentials or keys, and never log passwords or JWTs.
9. **Testing:** Cover business rules and endpoints with tests. `./mvnw clean verify` (backend) and `npm run lint && npm test -- --run && npm run build` (frontend) must pass before opening a pull request.

## Commits & Pull Requests
- Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(scope): ...`, `fix(scope): ...`, `docs: ...`, `test: ...`, `chore: ...`.
- Keep commits small and focused on one change.
- Branch names: `feature/<topic>`, `fix/<topic>`, `chore/<topic>`, `docs/<topic>`.
- Fill in the pull request template and make sure CI is green before requesting review.
