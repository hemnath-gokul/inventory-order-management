# Research and decisions

Checked on 2026-12-23 against commit `a137d0c` and the public live site (read-only requests).

## Decisions needed from the owner

| ID | Question | Recommendation | Blocks |
|---|---|---|---|
| **D1** | How will the browser reach the API? | Forward `/api/*` from Vercel to Railway so both share one site. | Any browser rollout |
| **D2** | Are 15 minutes (access) and 7 days (session) right? | Accept, and keep both configurable. | T006 |
| **D3** | How long should a demo login last? | A separate setting that keeps today's value. | T006 |
| **D4** | Does an admin password reset end sessions? | Yes (FR-011). | T017 |
| **D5** | How do Postman and other API clients move over? | They keep the access token only and sign in again when it expires. One forced re-login at cutover. | T019 |
| **D6** | Does `POST /login` need a CSRF token? | No. It takes JSON and the origin allowlist already refuses foreign sites. Require the token on `/refresh` and `/logout`. Requiring it on login breaks Postman and every current login test. This narrows AC08, so it needs approval. | T019 |
| **D7** | Keep the cart if a new login is unavoidable? | Not in 001. Record it as a follow-up. | Nothing |
| **D8** | After renewal, repeat other writes such as "receive stock"? | No. Renew, then ask the user to press the button again. Only orders have an idempotency key. | T025 |

## D1: deployment topology

| Fact | Evidence |
|---|---|
| The frontend is on `*.vercel.app` and the API on `*.up.railway.app`, which are different sites. | README, live bundle |
| The live bundle calls the Railway address directly. | Railway URL found in the deployed JavaScript |
| `/api/health` on the Vercel address returns the web page, not the API. | HTTP 200 `text/html`. `frontend/vercel.json` rewrites every path to `index.html` |
| Docker Compose is already same-origin: Nginx forwards `/api/`. | `frontend/nginx.conf` |

A `SameSite=Lax` cookie is not sent on background requests between two different sites. **As deployed today, the feature would not work in production.** It can be built and tested locally, but must stay switched off there.

The fix is configuration, not a new service:

1. Add an `/api/:path*` rewrite to Railway in `frontend/vercel.json`, **before** the catch-all rule.
2. Set `VITE_API_BASE_URL` to an empty value on Vercel. `axiosClient.ts` uses `??`, so empty is kept and means "same site".
3. For Vite development, add a matching dev proxy so local behaviour equals production.

[Vercel documents external rewrites](https://vercel.com/docs/routing/rewrites). They can now follow the upstream cache headers. Railway already sends `no-store` on API responses, so they should not be cached. Still to test on a preview: `Set-Cookie` passes through, the `Origin` header is accepted, and the client IP seen by `LoginRateLimiter` is the visitor's and not Vercel's. The app trusts forwarded headers (`forward-headers-strategy: framework`), so confirm a visitor cannot fake that IP.

Do not relax origin controls to make tests pass.

## Other findings that shape the design

- **Lookup cost.** `JwtAuthenticationFilter` already reads the user on every request. The session check adds to that read. It does not introduce the first one. Measure it.
- **Route order.** `SecurityConfig` refuses writes from anonymous and demo users. `/refresh` and `/logout` must be permitted before that rule, or an expired user gets 401 and a demo user 403.
- **Transactions.** `AuthService.login` is `readOnly = true`. Creating a session needs a writing transaction.
- **CSRF storage.** The app is stateless, so the CSRF token cannot live in an HTTP session. Use a cookie-based repository.
- **Time.** V8 stores UTC epoch seconds to avoid time zone surprises. Follow it. The baseline run found a test that fails only in Indian time (see `docs/sdd/TESTING.md`).
- **Switch.** Add an opt-in setting that is off by default, like `DEMO_ENABLED`.
- **Rollback.** The current verifier accepts any correctly signed token, including one whose session was revoked. Rolling back must therefore also change `JWT_SECRET`, which signs everybody out.
- **Tab coordination.** Use Web Locks or an equivalent tested mechanism. Without coordination, require sign-in after conflicting rotation. Never pass refresh secrets through JavaScript.

References: [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [RFC 9700 section 4.14](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14) for rotation principles. StockLedger uses its own login flow.
