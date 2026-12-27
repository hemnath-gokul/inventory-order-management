# Research and decisions

Checked on 2026-12-23 against commit `a137d0c` and the public live site (read-only requests). **Checked again on 2026-12-27** against `a5b3e83`. The complete design is in [architecture.md](architecture.md).

## Owner decisions

| ID | Question | Answer | Status |
|---|---|---|---|
| **D1** | How will the browser reach the API? | A same-origin proxy: Vercel forwards `/api/*` to Railway. Prepared in [vercel-proxy.md](contracts/vercel-proxy.md). Live settings stay as they are for now. | **Accepted** 2026-12-23 |
| **D2** | How long do logins last? | 15-minute access token. 7-day session, counted from login and never extended. | **Accepted** 2026-12-23 |
| **D3** | How long does a demo login last? | As long as today. It gets its own setting, which falls back to `JWT_EXPIRATION_MS`. | **Accepted** 2026-12-23 |
| **D4** | Does an admin password reset end sessions? | Yes, every session of that user. | **Accepted** 2026-12-23 |
| **D5** | How do Postman and scripts sign in? | With access tokens only. They sign in again when the token expires. | **Accepted** 2026-12-24 |
| **D6** | Which requests need CSRF protection? | Every request that uses the login cookie: browser sign-in, renewal and logout. Origin is checked strictly as well. API clients keep a separate route that never uses cookies. | **Accepted** 2026-12-24. Replaces the earlier recommendation to leave sign-in out |
| **D7** | Keep the cart if a new login is unavoidable? | Not in 001. It is in the [backlog](../../BACKLOG.md). Another user's cart must never be restored. | **Accepted** 2026-12-24 |
| **D8** | What may be repeated automatically? | Only order creation, and only with the original key, the same content, the same user and the same session. | **Accepted** 2026-12-24 |
| **D9** | What happens when the answer of a renewal is lost? | The same new token again, under four conditions. 10 seconds, chosen after a measurement. `REFRESH_RECOVERY_SECONDS=0` makes the rotation strict. The earlier proposal of 60 seconds with another new token was not approved. [Comparison](architecture.md#9-lost-renewal-answers-d9) | **Approved** 2026-12-27 for the design |
| **D10** | When does the page renew? | Only when a person does something and less than 30 seconds are left. No timer and no polling. | **Approved** 2026-12-27 |
| **D11** | How is the visitor's address checked? | On a Vercel preview, before any code. No purchase and no test that disturbs the live server. | **Approved and done** 2026-12-27. The server saw Vercel's address, so D13 is new |
| **D12** | Is there an idle limit? | 24 hours after the last renewal, in addition to the 7 days of D2. | **Approved** 2026-12-27 |
| **D13** | How does the server learn the visitor's address behind Vercel? | Vercel's own header, believed only together with a secret that Vercel adds. In every other case as today. [Reasons](architecture.md#the-visitors-address-d11-and-d13) | **Approved** 2026-12-27 for the design. Secret and variables later |
| **V11** | Which tables? | Two new ones, see [data-model.md](data-model.md). | **Approved in principle** 2026-12-27. The migration belongs to step 7.1 |

The owner also confirmed these requirements on 2026-12-23: no order retry under a different user (FR-012), demo restrictions stay (FR-007), a database outage does not clear the login (FR-014), a request that cannot be verified is never allowed (FR-014), and old and new versions work together during a rollout (FR-015).

## D6: how sign-in is protected

Today browsers and API clients share `POST /api/auth/login`. One route cannot both require a CSRF token and stay open to clients that have none, so the two get separate routes.

| Route | For | Cookie | CSRF token and origin check |
|---|---|---|---|
| `POST /api/auth/session` (new) | The website | Sets the refresh cookie | **Required** |
| `POST /api/auth/login` (unchanged) | Postman, scripts, and older copies of the website during a rollout | Never sets, reads or clears one | Not needed |

**Why `/login` is safe without a token.** CSRF abuses something the browser sends by itself, such as a cookie. `/login` creates nothing of that kind. It returns a token in the response body, which another site cannot read.

**What Spring Security provides**

- `CookieCsrfTokenRepository`, because the app keeps no server-side HTTP session. The cookie uses the `__Host-` prefix, so a neighbouring subdomain cannot plant one.
- `XorCsrfTokenRequestAttributeHandler`, the default, which changes the visible token on every response. The project uses Spring Security 7.2, whose ready setting for web apps (`csrf.spa()`) expects a cookie that scripts can read. Here the page gets the token from `/csrf`, so the parts are set one by one.
- The CSRF filter covers the three cookie routes only. All other writes need a bearer header, which a browser never adds by itself.
- Sign-in runs in our own controller, so Spring does not replace the CSRF token automatically. The code must do it after sign-in and logout.

**Origin check.** The `Origin` header must exactly match `CORS_ALLOWED_ORIGINS`. A **missing** header is refused too. Spring's CORS filter lets a missing header through, so this needs its own check.

**Alternatives rejected.** Requiring a token on `/login` for everyone breaks Postman and the older website. Recognizing browsers by a header or `User-Agent` is guesswork.

## D8: when an order may be repeated

All of these must hold. Otherwise the app shows a message and the person decides.

1. The first attempt failed with 401 because the access token had expired.
2. Renewal succeeded and returned the **same user and the same session**. The browser compares the user ID and the session ID inside the access token.
3. The `Idempotency-Key` and the request body are exactly the ones first sent.
4. It has not been repeated already.

If the person had to sign in again, that is a new session, so nothing is repeated automatically. The server is the second safeguard: keys belong to one user, and the same key with different content returns 422.

Reading data can be repeated freely. No other write is repeated, because only orders have duplicate protection.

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
- **Transactions.** `AuthService.login` has no transaction on purpose, so that many failed sign-ins cannot use up the connections. The session gets its own short writing transaction after the password check. *(Corrected on 2026-12-27.)*
- **Bell.** It asks when the page changes, not by the clock. So an idle tab never renews. *(New on 2026-12-27.)*
- **A new token is a new session today.** `axiosClient.ts` stops running requests and removes the kept order whenever the token changes. A renewal needs its own function. *(New.)*
- **Foreign keys on MySQL 9.7.** MySQL 9.6 and later use the first matching index. See [data-model.md](data-model.md#indexes-and-constraints). Tests must run on 9.7 too. *(New.)*
- **Time.** V8 stores UTC epoch seconds to avoid time zone surprises. Follow it.
- **Switch.** Add an opt-in setting that is off by default, like `DEMO_ENABLED`.
- **Rollback.** The current verifier accepts any correctly signed token, including one whose session was revoked. Rolling back must therefore also change `JWT_SECRET`, which signs everybody out.
- **Tab coordination.** Use Web Locks or an equivalent tested mechanism. Without coordination, require sign-in after conflicting rotation. Never pass refresh secrets through JavaScript.

## Corrections on 2026-12-27

| Before | Now | Why |
|---|---|---|
| `SameSite=Lax` | `SameSite=Strict` | RFC 10017 recommends it, and only our own page uses these routes |
| `__Host-` | `__Host-Http-` | The same source. Older browsers apply the rules of `__Host-` |
| Reuse always ends the session | With the exception of D9 | A reload at the wrong moment would sign an honest person out |
| D9: 30 seconds | 10 seconds, and the page waits 5 | Measured: every everyday case is covered |
| Forwarding with `rewrites` only | `routes` with a secret header (D13) | The server saw Vercel instead of the visitor |
| An additional index repairs a foreign key | Only if it comes first | Tested on MySQL 9.6, 9.7 and 26.10 |
| Proxy (T027) after the web app | Before it | The cookie works only with one address, so the web app could not be tested on a preview |

References: [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html) for browser apps, [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [RFC 9700 section 4.14](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14) for rotation principles. StockLedger uses its own login flow.
