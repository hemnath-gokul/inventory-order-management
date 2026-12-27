# Feature Specification: Keep a cashier signed in and make logout effective

**Feature Branch**: `001-refresh-tokens`
**Created**: 2026-12-23
**Status**: Approved 2026-12-24. **Additions of 2026-12-27** are approved for the design and marked with their decision. The complete design is in [architecture.md](./architecture.md), the decisions are in [research.md](./research.md). Not implemented.

A cashier may pause while building a cart. On return, either complete the sale exactly once or explain why a new login is required. An administrator must be able to rely on password changes ending existing access.

## Scope

**In:** regular browser sessions, read-only demo compatibility, checkout integrity.
**Out:** saving the cart across a forced login (D7, in the backlog), social sign-in, MFA, new roles, a session management dashboard, a change-password screen (see Assumptions).

## User Scenarios & Testing

### User Story 1 - Stay signed in and finish the sale (Priority: P1)

A cashier fills a cart, serves someone else, and comes back after the access token has expired. Pressing **Place Order** completes the sale once.

**Independent Test**: use a short test-only expiry, let access expire with a full cart, submit once, then count orders and ledger rows.

1. **Given** an expired access token and a valid session, **When** the cashier places an order, **Then** one order, one stock deduction and one ledger row per line exist.
2. **Given** a valid session, **When** the page is reloaded, **Then** the same user is shown without a login form.
3. **Given** an expired session, **When** any request is made, **Then** the user reaches the login page once, without a loop.

### User Story 2 - Logout and account changes end access (Priority: P1)

**Independent Test**: sign in from two clients, log out of one, then change the password.

1. **Given** a sign-in, renewal or logout request sent from another website, **When** it reaches the API, **Then** it is refused and nothing changes.
2. **Given** two signed-in devices, **When** one logs out, **Then** its old access token fails at once and the other device still works.
3. **Given** two signed-in devices, **When** the password is changed or an admin resets it, **Then** both must sign in again.

### User Story 3 - The recruiter demo is unchanged (Priority: P2)

**Independent Test**: run the existing demo tests, then confirm that a demo login sets no refresh cookie.

1. **Given** the demo is on, **When** a visitor clicks **Try the demo**, **Then** they get read-only access and no refresh cookie.

### User Story 4 - API clients keep working (Priority: P2)

**Independent Test**: run the current Postman flow with the feature on.

1. **Given** a script without cookies or a CSRF token, **When** it signs in through `/login`, **Then** it gets an access token, no cookie, and can place an order.

### Edge Cases

- Two tabs hit an expired token together.
- A second tab signs in as a different user. The cookie is shared by the whole browser, unlike today's per-tab `sessionStorage`.
- The network drops during renewal or logout. The page is reloaded while a renewal is running.
- The answer of a renewal is late and arrives after the answer of its repeat.
- The server is asleep when a renewal is needed.
- The database is unavailable while a request is being authenticated.
- A stolen, already used refresh credential is replayed.

## Requirements

`FR-0NN` and `ACNN` are the same item. `AC` is the ID used in the original pack, `FR` is the ID Spec Kit expects. FR-001 to FR-010 come from the pack. FR-011 to FR-015 were added after the code review and **confirmed by the owner on 2026-12-23**.

| ID | Requirement | Evidence | Today |
|---|---|---|---|
| **FR-001 / AC01** Sign in | A browser login keeps the existing `LoginResponse` fields and sets a protected refresh cookie. No refresh secret appears in JSON, browser storage or logs. New-mode access tokens stay in memory. | Login integration test, browser storage inspection | Missing |
| **FR-002 / AC02** Resume work | After reload or access expiry, one valid renewal restores the current user. The previous refresh credential is consumed. Expired sessions return to login without looping. | Fixed clock and reload test | Missing |
| **FR-003 / AC03** No duplicate checkout | When access expires during checkout, retry at most once, and only with the original `Idempotency-Key`, an identical body, the same user and the same session (D8). Exactly one order, stock decrement and corresponding ledger movement result. Never automatically repeat any other write. | MySQL checkout test, Axios request spy | Server side done (ADR-002). Client retry missing |
| **FR-004 / AC04** Sign out | Logout clears the cookie and immediately invalidates that session, including its access token. Repeating logout with valid CSRF protection returns 204. Another device remains signed in. | Two independent clients | Missing. Logout only clears browser state |
| **FR-005 / AC05** Account changes | A password change revokes all sessions. A disabled account cannot renew or use an old access token. *(2026-12-27)* Its sessions stay ended when it is enabled again. Role changes take effect server-side. | Integration tests for current account state | Partly done. The filter reloads the user on each request, so disabling and role changes already apply. No integration test proves it. Password change does not end access |
| **FR-006 / AC06** Competing requests | Concurrent calls in one browser share a renewal. Only one database rotation can consume each credential. Reuse of a consumed credential revokes its session, including the successor. *(D9)* Exception: the credential directly before the current one gets the same successor again, less than 10 seconds after its first use, while the session is open and that successor is unused. A repeat moves no time limit. No exception after a sign-out, a password change, a reset, a disabled account or any other end of the session. Strict rotation stays possible as a setting. | Parallel MySQL transactions, two-tab browser test | Missing |
| **FR-007 / AC07** Demo | Demo login never sets a refresh credential. It retains read-only restrictions and expires without silent renewal. Disabled demo stays unavailable. | Demo regression tests | Restrictions done. See FR-013 |
| **FR-008 / AC08** Browser actions | Browser sign-in, renewal and logout each require a valid CSRF token and an exactly matching `Origin`. Missing or wrong gives 403 before mutation (D6). The bearer-only route for API clients never sets or reads a cookie (D5). Keep login throttling, shared by both sign-in routes. A normal forbidden response never initiates renewal. | Security integration tests per route, bearer-only workflow test, Axios tests | Origin allowlist and throttling done. CSRF missing |
| **FR-009 / AC09** Failures | A failed network renewal is repeated once, then shows a recoverable message without repeating an order. It is never a silent sign-out. Failed logout clears local access and warns that server sign-out is unconfirmed. No silent re-login while logout is pending. | Offline browser test and retry | Missing |
| **FR-010 / AC10** Lifetime | Access lifetime is 15 minutes and session lifetime is 7 days from login. Rotation never extends the absolute deadline. At expiry both credentials fail. *(D12)* A session also ends 24 hours after its last renewal. | Boundary tests with an injected clock | Missing. `JwtService` reads the system time directly |
| **FR-011 / AC11** Admin reset *(new)* | `POST /api/users/{id}/reset-password` revokes every session of that user, like a self-service change. | Integration test | Missing |
| **FR-012 / AC12** Same person after renewal *(new)* | If renewal returns a different user or session than the tab was using, the tab drops its data and never replays the pending order. Order keys are scoped per user, so a replay as someone else would create a second order. | Two-tab test with two users | Missing |
| **FR-013 / AC13** Demo lifetime *(new)* | Demo access has its own lifetime setting. Shortening regular access to 15 minutes must not sign recruiters out after 15 minutes. | Unit test on the issued expiry | Missing. Both share `JWT_EXPIRATION_MS` |
| **FR-014 / AC14** Outage is not a logout *(new)* | If the database fails during authentication, return 503. The browser keeps its session and offers a retry. **The request is never allowed through**: when a token, session or user cannot be checked, nothing runs. | Filter test with a failing repository that asserts 503 and that the controller was not called | Server part done since Phase 5: a database failure gives 503, and nothing runs (`HttpErrorsOnRealServerTest`). The session check of this feature must do the same. The retry offer in the browser is missing |
| **FR-015 / AC15** Mixed versions *(new)* | With the feature off, or against an older backend, the new frontend behaves as today. Vercel deploys `main` automatically and Railway does not, so the two will be out of step. | Frontend tests with the feature off and on | Missing |
| **FR-016 / AC16** Visitor's address *(D13)* | Behind Vercel the login limit counts for the visitor. An address header is believed only with the correct secret. In every other case the address of Railway counts, as today, and direct calls keep working. The secret is never in the web app or a log and can be changed without a break. | Route tests with correct, previous, wrong and no secret. The Vercel variable on a preview. Two devices | Missing. Tested on 2026-12-27: with plain forwarding the server sees Vercel |

### Key Entities

- **Session**: one signed-in browser of one user, with a fixed end time and an optional revoked time.
- **Refresh credential**: one single-use renewal ticket belonging to a session. Only its digest is stored.

## Success Criteria

- **SC-001**: In 100% of expired-token checkout tests, exactly one order and one stock deduction exist.
- **SC-002**: The first request after logout or a password change is refused.
- **SC-003**: A reload inside the session lifetime never shows the login form.
- **SC-004**: All existing backend and frontend tests still pass, and service coverage stays at or above 70%.

## Assumptions

- There is no change-password screen in the frontend, only the API and the admin **Reset Password** dialog. FR-005 is checked through the API. A screen would be a separate feature.
- The cart lives only in the New Order page's memory, so a forced login loses it. This feature explains why a login is needed. Saving the cart is a separate backlog item (D7).
- Nothing renews without a person: the bell asks when the page changes, and there is no timer (D10). The 7-day limit is absolute. The idle limit is decision D12.
- One browser has one signed-in person. Today each tab can have its own.
