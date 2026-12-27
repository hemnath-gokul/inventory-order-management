# HTTP contract: /api/auth

**Approved in principle, 2026-12-27, nothing is built.** Overview and diagrams: [architecture.md](../architecture.md).

Use existing error DTOs and request IDs. In new browser mode use same-origin requests. Preserve legitimate non-browser integrations through an explicitly tested migration plan.

| Method and route | Expected response | Failure |
|---|---|---|
| GET /csrf (new) | 200 with CSRF token and header name for browser client | 404 when the feature is off (a server from before the feature answers 401), 503 unavailable |
| POST /session (new) | Browser sign-in. 200 LoginResponse, new session and refresh cookie. Ends the session that the same browser had before. CSRF token and allowed origin required | 401 invalid, 403 bad CSRF or origin, 404 when the feature is off, 429 throttled |
| POST /login | API clients. 200 LoginResponse as today. Never sets, reads or clears a cookie | 401 invalid, 429 throttled |
| POST /refresh (new) | Empty body, cookie, CSRF token and allowed origin required. 200 LoginResponse and rotated cookie. The token directly before the current one gets the **same** successor again for less than 10 seconds, only while the session is open and that successor is unused (D9) | 401 absent, expired, idle for too long, revoked or reused, 403 bad CSRF or origin, 503 unavailable |
| POST /logout (new) | 204, clear cookie and revoke identified session, including when access has expired. With a cookie: CSRF token and allowed origin required. With only a bearer header: ends that token's session | 403 bad CSRF or origin, 503 if revocation cannot be confirmed |
| POST /change-password | Existing success body, revoke all sessions and clear cookie | Preserve existing validation errors |
| GET /me | Current UserResponse for valid bearer | 401 invalid session |
| GET and POST /demo | Preserve status and login behavior. Never sets, reads or clears a cookie | 404 when disabled, as today |
| POST /api/users/{id}/reset-password | Existing success body, revoke that user's sessions | Existing errors |
| PUT and PATCH routes of /api/users that disable an account | Existing success body, revoke that user's sessions | Existing errors |

## Rules

- **Response shape.** LoginResponse keeps `accessToken`, `tokenType`, `expiresIn`, `user`. `expiresIn` is in **milliseconds** today (`86400000` is 24 hours). Keep that unit.
- **Caching.** Session responses must carry `Cache-Control: no-store`. Spring Security already adds it. Add a test so it stays.
- **CSRF (D6).** Every route that sets or uses the refresh cookie requires a Spring Security CSRF token **and** an `Origin` that exactly matches the allowlist: `/session`, `/refresh`, and `/logout` with a cookie. A missing `Origin` is refused. Failure gives 403 before anything changes. Requests that authenticate with a bearer header are not exposed to CSRF and stay exempt.
- **API clients (D5).** `/login` and bearer requests behave as today and ignore any cookie. A token from `/login` still belongs to a session row without a refresh credential, so logout, password changes and admin resets end it at once.
- **Visitor's address (D13).** The server believes `x-vercel-forwarded-for` only together with the correct secret header of our own Vercel project. Otherwise it uses the address from Railway, as today. A wrong or missing secret never changes the answer. [All cases](../architecture.md#the-visitors-address-d11-and-d13).
- **Login throttling** counts `/session` and `/login` together. Otherwise a second route would double the number of guesses.
- **Session ID.** Regular access tokens carry a non-secret session ID. The browser uses it for the D8 check. The response shape does not change.
- Obtain a fresh CSRF token after authentication changes as required by the implementation. Use independent CSRF and refresh credentials.
- **Cross-origin development.** Use the Vite proxy (T027), so `CorsConfig` needs no CSRF header.
- **CSRF cookie.** `__Host-Http-stockledger_csrf`, Secure, HttpOnly, SameSite=Strict, Path=/. The page gets the token from the `/csrf` response, so scripts never read the cookie.
- **CSRF failure** has its own error code, so that the web app does not take it for a missing permission.
- **Database failure.** Protected requests return 503, not 401 (FR-014). 502, 503 and 504 can also mean that the server is waking up. The web app never treats them as a sign-out.
- **Wrong use** of the new routes gives 405, 406, 413 or 415 in the common error form (BUG-003).

## Cookie

Proposed production cookie: `__Host-Http-stockledger_refresh`, Secure, HttpOnly, SameSite=Strict, Path=/, no Domain, Max-Age bounded by remaining session lifetime. Clear using matching scope and Max-Age zero. RFC 10017 recommends both the prefix and `Strict`. A browser that does not know `__Host-Http-` still applies the rules of `__Host-`. The prefix needs a secure page, so use local HTTPS for browser validation.

When a signed-in browser switches to the demo, it calls `/logout` first and `/demo` only after that succeeds. `/demo` itself never reads or changes a cookie. Otherwise another website could end someone's session through it, because it has no CSRF check. Do not silently restore a prior identity.
