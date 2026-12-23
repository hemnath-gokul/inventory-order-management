# Draft HTTP contract: /api/auth

Use existing error DTOs and request IDs. In new browser mode use same-origin requests. Preserve legitimate non-browser integrations through an explicitly tested migration plan.

| Method and route | Expected response | Failure |
|---|---|---|
| GET /csrf (new) | 200 with CSRF token and header name for browser client | 404 when the feature is off, 503 unavailable |
| POST /login | 200 LoginResponse and new regular session cookie | 401 invalid, 429 throttled |
| POST /refresh (new) | Empty body, cookie required. 200 LoginResponse and rotated cookie | 401 absent, expired, revoked or reused |
| POST /logout (new) | 204, clear cookie and revoke identified session, including when access has expired | 503 if revocation cannot be confirmed |
| POST /change-password | Existing success body, revoke all sessions and clear cookie | Preserve existing validation errors |
| GET /me | Current UserResponse for valid bearer | 401 invalid session |
| GET and POST /demo | Preserve status and login behavior. Never issue a refresh token | 404 when disabled, as today |
| POST /api/users/{id}/reset-password | Existing success body, revoke that user's sessions | Existing errors |

## Rules

- **Response shape.** LoginResponse keeps `accessToken`, `tokenType`, `expiresIn`, `user`. `expiresIn` is in **milliseconds** today (`86400000` is 24 hours). Keep that unit.
- **Caching.** Session responses must carry `Cache-Control: no-store`. Spring Security already adds it. Add a test so it stays.
- **CSRF.** Require a verified origin and Spring Security CSRF proof on `/refresh` and `/logout`. Missing or bad proof gives 403. `/login` is decision D6. Requests that authenticate with a bearer header are not exposed to CSRF and stay exempt.
- Obtain a fresh CSRF token after authentication changes as required by the implementation. Use independent CSRF and refresh credentials.
- **Cross-origin development.** `CorsConfig` does not allow a CSRF header today. A Vite proxy avoids needing it. Otherwise add the header name and nothing wider.
- **Database failure.** Protected requests return 503, not 401 (FR-014).

## Cookie

Proposed production cookie: `__Host-stockledger_refresh`, Secure, HttpOnly, SameSite=Lax, Path=/, no Domain, Max-Age bounded by remaining session lifetime. Clear using matching scope and Max-Age zero. The `__Host-` prefix needs a secure page, so use local HTTPS for browser validation.

Invalidate any previous regular browser session on a switch to demo. Do not silently restore a prior identity.
