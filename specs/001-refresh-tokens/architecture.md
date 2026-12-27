# Feature 001: final architecture for sign-in and sessions

**Date:** 2026-12-27, checked against `main` at `a5b3e83`. **Status:** all design decisions are approved, D9 and D13 on 27 December. Step 7.1 has not started and needs its own approval. **Nothing is built and no migration is applied.**

This is the document to read first. Details are in [data-model.md](data-model.md) (exact tables), [contracts/auth.md](contracts/auth.md) (routes), [research.md](research.md) (decisions) and [tasks.md](tasks.md) (work list). Each part has a technical text and one **in simple words**.

**In one paragraph:** today a sign-in gives one pass for 24 hours that nobody can take back. The new design gives a short pass (15 minutes) and a renewal ticket that is changed at every use. The server keeps a list of open sessions, so a sign-out or a password change works at once.

**In simple words, the whole system.** Think of a hotel. The **access token** is a key card that works for 15 minutes. The **refresh token** is a claim ticket that you can swap for a new key card, and each swap also gives you a new ticket. The **session** is your line in the guest book at the reception. If the reception crosses out your line, no card and no ticket works any more.

## Contents

1. [Today](#1-current-architecture) · 2. [Proposal](#2-proposed-architecture) · 3. [Access token](#3-access-token) · 4. [Refresh token](#4-refresh-token-and-rotation) · 5. [Storage](#5-where-tokens-are-kept) · 6. [Expiry and renewal](#6-expiry-and-renewal-d10) · 7. [Sign-out](#7-sign-out-and-revocation) · 8. [Tabs](#8-several-tabs-and-simultaneous-requests) · 9. [Lost answers, D9](#9-lost-renewal-answers-d9) · 10. [Cart and orders](#10-cart-and-orders-bug-007-and-bug-010) · 11. [Roles](#11-roles) · 12. [Database](#12-database-v11) · 13. [Migration and rollback](#13-migration-and-rollback) · 14. [Railway](#14-railway-serverless) · 15. [Performance](#15-memory-and-performance) · 16. [Security](#16-security-requirements) · 17. [Tests](#17-tests) · 18. [Milestones](#18-milestones-and-pull-requests) · 19. [Decisions](#19-decisions-for-the-owner) · 20. [Sources](#20-sources)

## 1. Current architecture

| Part | Today |
|---|---|
| Sign-in | `POST /api/auth/login` checks the password and the login limit, then returns a signed JWT for 24 hours |
| Each request | The filter checks the signature, then reads the user by e-mail. A disabled user is refused at once |
| Storage | The JWT is in `sessionStorage` of the tab, where scripts can read it |
| Sign-out | Only the browser forgets the token. A copy of it works until it expires |
| Password change, admin reset | Old tokens keep working |
| Tabs | Each tab has its own sign-in |
| Website and API | On two different sites (Vercel and Railway), so a protected cookie would not be sent |

Good and unchanged: role rules on the server, login limit, read-only demo, 503 when the database is down, order keys.

**In simple words:** the key card works for a whole day. If you lose it, nobody can block it.

## 2. Proposed architecture

```mermaid
flowchart LR
  subgraph B[Browser]
    P[Web page<br/>access token in memory]
    C[(Refresh cookie<br/>not readable by scripts)]
  end
  subgraph V[Vercel, one address]
    S[Web files]
    X[Forwards /api]
  end
  subgraph R[Railway]
    A[Spring Boot<br/>checks token and session]
    D[(MySQL<br/>users, auth_sessions,<br/>refresh_credentials)]
  end
  P --> S
  P -->|/api with access token| X
  C -->|sign-in, renewal, sign-out| X
  X --> A --> D
  T[Scripts, Postman] -->|/login, access token only| A
```

| Part | Change |
|---|---|
| Address | The page calls `/api` on its own address and Vercel forwards it (D1). Only then the cookie works |
| Tokens | Access token 15 minutes. Refresh token in a protected cookie, changed at every use |
| Server | One row for each session. Every request checks it |
| Scripts | Keep `/login` and never use a cookie (D5) |
| Demo | Unchanged: own lifetime, no refresh token, read-only |

RFC 10017 calls this pattern a *token-mediating backend*: the server keeps the long-lived secret away from page scripts and hands out short access tokens. Its stronger variant gives the page no token at all. That would put every request on a cookie, so every write would need CSRF protection and scripts a second way in. For this shop the gain does not justify the change.

**In simple words:** the reception now has a guest book, and the key cards are short-lived.

## 3. Access token

| Property | Value |
|---|---|
| Form | JWT with an HMAC signature, as today |
| Content | E-mail, role (for information), issue time, end time, **new:** `sid`, the number of the session |
| Lifetime | 15 minutes, never longer than the session. Demo: own setting, as today |
| Checked at each request | Signature, end time, session open, user enabled and the same |
| Renewed | By a refresh token only |

A token without `sid` is accepted only for the demo role. When the switch is off, today's rules apply, but a token that has a `sid` is still checked against its session.

```mermaid
sequenceDiagram
  autonumber
  participant P as Web page
  participant F as Server filter
  participant D as MySQL
  participant C as Controller
  P->>F: Request with access token
  F->>F: Signature and end time
  alt invalid or expired
    F-->>P: 401
  else valid
    F->>D: Session, user and role by session number
    alt database does not answer
      F-->>P: 503, nothing runs
    else session ended, past its end, or user disabled
      F-->>P: 401
    else open
      F->>C: Run with the role from the database
      C-->>P: Answer, or 403 if the role is not allowed
    end
  end
```

**In simple words:** the door reads the card and looks in the guest book. If the guest book cannot be read, the door stays closed, but you are not thrown out of the hotel.

## 4. Refresh token and rotation

| Property | Value |
|---|---|
| First token | 32 random bytes from `SecureRandom` |
| Next token | Calculated: HMAC-SHA256 of the presented token, the session number and the next generation, with a server key. Without the key nobody can calculate it. The reason is in [section 9](#9-lost-renewal-answers-d9) |
| Server key | Derived from `JWT_SECRET` with its own label. No new variable |
| In the database | Only the SHA-256 digest, see [below](#how-the-same-token-comes-back-without-being-stored) |
| Generation | 1, 2, 3 and so on. The session row knows the current one |
| Lifetime | The end of the session. A renewal never moves it |

```mermaid
sequenceDiagram
  autonumber
  participant P as Web page
  participant S as Session service
  participant D as MySQL
  P->>S: POST /refresh, cookie with token n, CSRF token
  S->>S: Origin and CSRF token correct? Otherwise 403
  S->>D: Find digest of token n
  S->>D: Lock the session row, read it again
  alt session ended, past its end or idle limit, user disabled
    S-->>P: 401, cookie removed
  else n is the current generation
    S->>D: Mark n as used, store digest of n+1, current = n+1
    S->>D: Commit
    S-->>P: 200, new access token, cookie with token n+1
  else n is the one before, inside the short window
    S-->>P: 200, new access token, the same token n+1 again
  else any older or later use
    S->>D: End the session, reason REUSE, commit
    S-->>P: 401, cookie removed
  end
```

Two rules matter in the code:

- **Revoke, commit, then answer 401.** An exception inside the transaction would undo the revocation.
- **Read after the lock.** MySQL shows a transaction the state from its first read. The session and the token are read again with `FOR UPDATE`, the same lesson as in [BUG-007](../bug-007-order-replay/spec.md).

**In simple words:** you hand in ticket 7 and get ticket 8. If someone comes with ticket 5, a copy is going around, and the reception crosses out the guest line.

### How the same token comes back without being stored

The server must be able to send token 8 a second time, but it never keeps token 8 itself.

```text
key     = HMAC-SHA256(JWT_SECRET, "stockledger refresh rotation v1")
token 8 = HMAC-SHA256(key, token 7 | session number | 8)
stored  = SHA-256(token 8)
```

1. First use of token 7: the server calculates token 8, stores its digest and sends token 8.
2. Second use of token 7, inside the window: the browser brings token 7 again. The server calculates token 8 again and compares its digest with the stored one. Only if they are equal, it sends token 8.

| Other way | Why not |
|---|---|
| Store token 8 as text | A leaked database would open every session |
| Store it encrypted | Works, but needs one more column, a second key and a job that deletes it after the window |
| Keep it in the memory of the server | Lost when the server restarts or falls asleep |

**What each leak means:**

| Leaked | Result |
|---|---|
| Only the database | Digests cannot be turned back, and without the key no next token can be calculated |
| Only one used token | After the window it ends the session |
| `JWT_SECRET` | The attacker can sign access tokens, as today, and with a copied refresh token also calculate the next ones. The answer is a new secret **and** ending all sessions |

After a change of `JWT_SECRET` the refresh tokens still work, because they are found by their digest. Only a repeat inside the window fails, and that ends the session.

## 5. Where tokens are kept

| Item | Place | Can a script read it? |
|---|---|---|
| Access token | Memory of the page. Gone after a reload | Yes, for 15 minutes at most |
| Refresh token | Cookie `__Host-Http-stockledger_refresh`: `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`, no `Domain` | No |
| CSRF token | Memory of the page. Its partner is a second `HttpOnly` cookie, `__Host-Http-stockledger_csrf` | Only the memory part |
| "Somebody is signed in" | One flag in `localStorage`, without a name or a token | Yes, harmless |
| Order without an answer | `sessionStorage`, as in [BUG-010](../bug-010-cart-recovery-warning/spec.md) | Yes, no token and no names |
| Demo token | `sessionStorage`, as today, read-only | Yes |
| Server | Only digests | |

- **`SameSite=Strict` instead of `Lax`** is a correction: RFC 10017 recommends it. It costs nothing here, because only our own page calls these routes. Opening the shop from a link in an e-mail still works.
- **The `__Host-Http-` prefix** is also from RFC 10017. A browser that does not know it still applies the rules of `__Host-`.
- **The flag** saves a useless renewal, and a wake-up of the server, for a visitor who is not signed in.

**In simple words:** the important ticket is in a pocket that the page itself cannot open.

## 6. Expiry and renewal (D10)

| Limit | Value | Counted from |
|---|---|---|
| Access token | 15 minutes | Issue |
| Session, absolute | 7 days (D2) | Sign-in, never extended |
| Session, idle | 24 hours (D12) | Last renewal. A repeat inside the window does not count |

**Renewal only when it is needed (D10):**

1. A person does something that needs the server, and the access token has less than 30 seconds left. The page renews first, then sends the request once.
2. After a reload, if the flag says that somebody is signed in.
3. As a safety net, after an unexpected 401. Then only reads are repeated, and an order under the rules of [section 10](#10-cart-and-orders-bug-007-and-bug-010).

**When a renewal gets no answer,** the page waits 5 seconds and repeats it once with the same token. The repeat is **not** cut off after 5 seconds, because the server may be waking up (section 14). If it fails too, the page shows a message and lets the person decide.

There is **no timer, no polling and no renewal in an idle tab**. The notification bell already works like this: it asks when the page changes, not by the clock.

Why before and not only after a 401: only orders may be repeated by themselves (D8). Without rule 1, saving a product after a break of 15 minutes would fail.

At the end of a session the page goes to the sign-in **once** and says why. An answer 502, 503 or 504, or no answer, is never a sign-out.

### Sign-in

```mermaid
sequenceDiagram
  autonumber
  participant P as Web page
  participant V as Vercel
  participant A as Server
  participant D as MySQL
  P->>V: GET /api/auth/csrf
  V->>A: forwarded
  alt switched off (404) or older server (401)
    A-->>P: 404 or 401, the page uses /login as today
  else switched on
    A-->>P: CSRF token
    P->>A: POST /api/auth/session through Vercel<br/>e-mail, password, CSRF token
    A->>A: Origin, CSRF token, login limit
    A->>D: Check the password, without a transaction
    alt wrong password
      A->>D: Count the failure
      A-->>P: 401, always the same message
    else correct
      A->>D: Short transaction: lock the user, check again,<br/>end the old session of this browser,<br/>new session and token 1
      A-->>P: 200, access token, refresh cookie, new CSRF token
      P->>P: Tell the other tabs that the person changed
    end
  end
```

The password check runs outside a transaction on purpose, so many failed sign-ins cannot use up the connections. Locking the user for a moment afterwards closes a small gap: a sign-in with the old password at the very moment of a password change.

**In simple words:** you get a new card when you need one, not every few minutes. Whoever does nothing causes no work.

## 7. Sign-out and revocation

| Event | Ends | Reason in the database |
|---|---|---|
| Sign-out | This session, in all tabs of the browser | `LOGOUT` |
| Another sign-in in the same browser | The session before it | `REPLACED` |
| Password change | All sessions of the person | `PASSWORD_CHANGE` |
| Reset by an administrator | All sessions of the person | `ADMIN_RESET` |
| Account disabled | All sessions. **New:** they stay ended when the account is enabled again | `ACCOUNT_DISABLED` |
| Used token outside the rules | This session | `REUSE` |

Each of these also ends the second chance of [section 9](#9-lost-renewal-answers-d9) at once.

```mermaid
sequenceDiagram
  autonumber
  participant P as Tab 1
  participant T as Tab 2
  participant A as Server
  participant D as MySQL
  P->>P: Take the session lock of the browser
  P->>A: POST /logout, cookie, CSRF token
  alt server answers
    A->>D: Session ended, reason LOGOUT, commit
    A-->>P: 204, cookies removed
  else no answer
    P->>P: Clear everything here, remember "sign-out pending", warn the person
    Note over P,T: No renewal while it is pending.<br/>The next visit repeats the sign-out first
  end
  P->>T: Message "signed out"
  T->>T: Remove data, access token and kept order
  T->>A: Any request with the old access token
  A->>D: Session ended
  A-->>T: 401
```

To end all sessions of a person, the server first reads their numbers and then updates them by primary key in ascending order. So it locks only these rows, always in the same order.

**In simple words:** the reception crosses out your line. Every card and every ticket stops at once, also a stolen one.

## 8. Several tabs and simultaneous requests

**In the browser**

- Sign-in, renewal and sign-out use one lock for the whole browser (Web Locks). So a late answer for one person cannot replace the cookie of the next.
- Inside a tab, all waiting requests share one renewal.
- Messages between tabs say only "signed in as user 5, session 81" or "signed out". Never a token.
- If a renewal returns another person or another session, the tab removes everything and repeats nothing (FR-012).
- **New for people:** one browser has one person. Today two tabs can have two.

**On the server**, for browsers without the lock, or when it fails:

```mermaid
sequenceDiagram
  autonumber
  participant A as Tab 1
  participant B as Tab 2
  participant S as Server
  participant D as MySQL
  par at the same moment
    A->>S: Renew with token 7
  and
    B->>S: Renew with token 7
  end
  S->>D: Tab 1 locks the session
  Note over S,D: Tab 2 waits for the lock
  S->>D: 7 used, 8 stored, commit
  S-->>A: Access token, token 8
  S->>D: Tab 2 gets the lock: current is 8, 7 was used just now
  S-->>B: Access token, the same token 8
  Note over A,B: The order of the answers<br/>does not matter. The browser has token 8
```

**In simple words:** the tabs queue at the reception. If two hand in the same ticket together, both get the same new one.

## 9. Lost renewal answers (D9)

**The problem.** The server has changed the ticket, but the answer never arrives. The browser still has the used ticket, and so does a thief with a copy. The server cannot tell them apart. **A reload at the wrong moment is enough.** It does not need a bad network.

### What the official guidance says

| Source | Content, in my words |
|---|---|
| RFC 9700, section 4.14.2 | Clients without a secret need rotation or tokens bound to the sender. On reuse, the active token is revoked. A lost answer is not mentioned. Tokens should also expire after inactivity |
| RFC 10017, section 6.3.2.3 | The same rule for browser apps, plus a maximum or an idle lifetime. A renewal must not extend a fixed end |
| RFC 10017, section 5.1.2 | Rotation alone does not stop an attacker who constantly reads the newest token from the browser |
| OWASP, session management | Idle and absolute limits for all sessions. When an ID is renewed, the old one may stay valid for a short safety interval |
| Okta | Grace period 30 seconds by default, 0 to 60 allowed |
| Auth0 | Overlap is off by default. If it is on, only the token directly before is accepted |
| Supabase | 10 seconds. The parent of the active token gets **the same active token** again, without a time limit |

So no standard defines such a window, and none of the texts I read forbids it. It is a common, deliberate exception, and it should be as small as possible.

### Five approaches

| | A. Strict | B. Window with a new token | **C. Window with the same token** | D. No rotation, a plain session cookie | E. Token bound to the device (DPoP) |
|---|---|---|---|---|---|
| **Rule** | A used token always ends the session | For some seconds, the used token gives another new one. The unused successor is cancelled | For some seconds, the used token gives exactly the same successor | One secret for the whole session | Each request proves that it has a private key |
| **Lost answer** | Honest person is signed out, cart lost | Solved in the window | Solved in the window | Cannot happen | Can happen, but is harmless without rotation |
| **Late first answer** | Signed out | **Weak:** the cancelled token can arrive last, and the next renewal ends the session | Solved, both answers are equal | Cannot happen | Harmless |
| **Copy is detected** | At the second use | At the second use after the window, or when the cancelled one is used | At the second use after the window | **Never** | A copy is useless without the key |
| **Ending a session** | At once | At once | At once | At once | At once |
| **Two tabs together** | One of them ends the session, unless the browser lock works | Only one of two answers is valid | Both are valid and equal | No problem | No problem |
| **Valid tokens at one time** | 1 | 1, and the used one in the window | 1, and the used one in the window | 1 | 1 |
| **Work** | Small | Medium | Medium, one calculation more | Smallest | Large, key handling in the browser |
| **Used by** | Auth0 default | Okta, Auth0 with overlap | Supabase, similar | Classic web sessions | Banks and high-risk APIs |

### How long is long enough? Measured on 27 December

The question: **how many seconds after its first use does an honest token come back?** Measured in Chromium with the real built files of the web app, a test page and a simulated network. The page sends three requests at its start, as planned.

| Case | Home network | Slow 4G, phone | Slow 3G, phone | 10 s | 30 s |
|---|---|---|---|---|---|
| Two tabs together | 0.0 s | | | Enough | Enough |
| The connection breaks, the page repeats | 0.1 s | 0.4 s | 1.1 s | Enough | Enough |
| Reload during the renewal | 0.4 s | 1.1 s | 2.2 s | Enough | Enough |
| No answer, the page repeats after 5 s | 5.0 s | 5.0 s | 5.0 s | Enough | Enough |
| Reload, and the browser has no saved files | 0.5 s | 2.9 s | 9.5 s | Only just | Enough |
| No network at all for 9 s | | 9.0 s | | Only just | Enough |
| No network at all for 12 or 20 s | | 12 or 20 s | | **Sign in again** | Enough, if the page is still trying |

These are the longest of 2 to 8 runs for each case. Not measured: Firefox, WebKit, a real phone, and Railway under load. A **slow server** is no problem, because the time starts when the server uses the token, not when the page sends it.

| | 10 seconds | 30 seconds |
|---|---|---|
| Everyday cases above | All | All |
| Long gap in the network at exactly the wrong moment | Sign in again | Mostly solved |
| Time in which a copied, used token still works | A third | |
| Share of the time between two renewals (15 minutes) | About 1% | About 3% |

### Decision: C, with 10 seconds (approved on 27 December)

10 seconds are the shortest time that covers every everyday case, **if the page waits only 5 seconds** before its repeat. 5 seconds would not even cover that repeat. 30 seconds only add rare cases, and their cost is one sign-in, never a lost or doubled order.

A used token is answered with the same successor only if **all** of these are true:

1. It is the token **directly before** the current one. So its successor is current and was never used.
2. It was first used **less than 10 seconds** ago. A repeat does not start the time again.
3. The session is open, inside both limits, and the user is enabled.
4. The calculated successor has the digest that is stored.

Anything else ends the session. Further rules:

- A repeat changes **nothing** in the database: not the first use, not the end of the session, not the idle time.
- After a sign-out, a password change, a reset, the disabling of the account or any other end of the session there is **no** second chance. The repeat looks at session and user again, under the lock.
- Each use of the window is logged with the session number, never with a token.
- The value is a setting, `REFRESH_RECOVERY_SECONDS`, from 0 to 30, normally 10. **0 means strict rotation**: every second use ends the session. The server refuses to start with another value.
- Times are whole seconds, so the real window is between 9 and 10 seconds, never longer.

**Before it is switched on (7.6),** the behaviour is checked in Chromium, Firefox and WebKit **and on a real phone** (T039). Until then the measurement counts only for Chromium.

**Why this and not my first suggestion (B, 60 seconds):** B fails when the first answer is only late. C does not, because both answers are the same. C also needs no "cancelled" state, the generation number is enough.

### Compared with the two RFCs

**The window is our own decision. It is not part of OAuth, and no RFC asks for it.** StockLedger is no OAuth server either, so the RFCs are a measure, not a duty.

| Point | RFC 9700 and RFC 10017 | This design |
|---|---|---|
| New refresh token at every use | Yes, or a token bound to the device | Yes |
| A used token comes back | The active token is revoked | The same, **except** inside the window |
| Fixed end, not moved by a renewal | Yes, or an idle limit | Both |
| End after sign-out or a password change | Named as a possible measure | Yes, at once, also for the access token |
| Tokens cannot be guessed | Required | 256 random bits, then HMAC-SHA256 |
| Refresh token away from page scripts | Recommended by RFC 10017 for a server like ours | `HttpOnly` cookie |

### What remains

- **Inside the window** somebody with a copied cookie is not noticed at that moment. The copy is noticed at the next renewal, unless one side stays silent or both renew within the same 10 seconds again.
- **A thief who is first and a person who never returns** are a gap in every kind of rotation. The idle limit and the fixed end close it.
- **An honest late repeat** after more than 10 seconds looks like a theft and ends the session. The person signs in again.
- **A harmful script** in the open page can use the session without copying anything. Rotation does not help against that.

If you prefer the simplest safe system, D is an honest alternative: about half the code, but no sign of a stolen cookie.

```mermaid
sequenceDiagram
  autonumber
  participant P as Web page
  participant S as Server
  participant D as MySQL
  P->>S: Renew with token 7
  S->>D: 7 used, digest of 8 stored, commit
  S--xP: The answer is lost (reload, network)
  P->>S: Repeat with token 7, seconds later
  S->>D: Lock the session: current is 8, 7 used 4 s ago, session open
  S->>S: Calculate 8 again from 7, compare its digest
  S-->>P: 200, access token, token 8
  Note over P,S: After 10 s, or once 8 was used:
  P->>S: Token 7
  S->>D: Session ended, reason REUSE
  S-->>P: 401, sign in again
```

**In simple words:** you hand in ticket 7, and the new ticket falls on the floor. If you come back within 10 seconds, you get the same ticket 8. After that, the reception must assume that somebody copied your ticket.

## 10. Cart and orders (BUG-007 and BUG-010)

There are two different lost answers:

| Lost | Was an order saved? | What makes the repeat safe |
|---|---|---|
| Answer of the **renewal** | No, no order was sent yet | Section 9 |
| Answer of the **order** | Perhaps | The original `Idempotency-Key` |

**An order after a break:** renew, then send it once. If it still gets a 401, the page renews and repeats the order **once**, only if (D8) the first answer was a 401, person and session are the same, key and content are the same, and it was not repeated before. A 401 comes before the order code runs, so nothing was saved.

| Case | Result |
|---|---|
| Answer of the order lost, then the token expires | The warning of BUG-010 stays. **Place Order** renews and sends the original key: one order |
| Repeat while the first is still running | One order, the repeat returns it (BUG-007) |
| Reload during a renewal | The kept order comes back with its key |
| Session ended | Kept order removed, and the message says that the order may have been saved |
| Another person signs in | Nothing is shown and nothing is repeated |

**Trap for the code:** today every new token counts as a new session in `axiosClient`. It stops running requests and removes the kept order. A renewal needs its own function that changes only the token. A sign-out in another tab must remove the kept order in all tabs.

Keeping a cart across a new sign-in stays outside this feature (D7).

**In simple words:** a new key card does not touch your shopping cart. And the same order form is never booked twice.

## 11. Roles

| Role | Session | Rules |
|---|---|---|
| Administrator | Yes | As today |
| Employee | Yes | As today, purchase amounts stay hidden (SEC-001) |
| Demo | None. Token without `sid`, own lifetime | Read-only, no renewal |

- The role is always read from the database, never from the token. A changed role works at the next request.
- A 403 never starts a renewal. A 403 for a wrong CSRF token must not start the check for a changed role, so it gets its own error code.
- `/csrf`, `/session`, `/refresh` and `/logout` are allowed before the rule that blocks writes. Otherwise a person with an expired token could not renew.

**In simple words:** what you may do is written in the guest book, not on the card.

## 12. Database (V11)

The exact SQL, with every index, constraint and the cleanup, is in [data-model.md](data-model.md).

```mermaid
erDiagram
  roles ||--o{ users : "has"
  users ||--o{ auth_sessions : "signs in"
  auth_sessions ||--o{ refresh_credentials : "has, deleted together"
  users ||--o{ orders : "creates"
  users {
    bigint id PK
    varchar email UK
    boolean enabled
    bigint role_id FK
  }
  auth_sessions {
    bigint id PK "the sid in the token"
    bigint user_id FK
    bigint created_at_epoch
    bigint expires_at_epoch "never moved"
    int current_generation "empty for scripts"
    bigint revoked_at_epoch "empty while open"
    varchar revoke_reason
  }
  refresh_credentials {
    bigint id PK
    bigint session_id FK
    int generation "unique in a session"
    char digest UK "SHA-256"
    bigint issued_at_epoch
    bigint consumed_at_epoch "empty while current"
  }
  orders {
    bigint id PK
    bigint created_by FK
    varchar idempotency_key "unique per user"
  }
```

**A finding from the test of the tables:** since MySQL 9.6 a foreign key is not checked when the **first** index that starts with its column also has another column that is empty in the new row. My first draft had such an index and accepted a session of an unknown user. The draft is corrected, and both versions now refuse it. The same effect exists on `orders.created_by`. That is a defect of its own, [DATA-001](../data-001-order-creator-key/spec.md), and not part of Phase 7.

**Simultaneous use, tested on throwaway MySQL 8.0.46 and 9.7.4:** 150 times ten renewals at once gave exactly one successor each. The details and the limits of a transaction are in [data-model.md](data-model.md#transactions-and-locks).

**Kept:** a session and its tokens until one day after the end of the session, at most 8 days. So a used token is still recognised.
**Cleanup:** at most 20 old sessions after a successful sign-in, and once an hour while the server is awake.

**In simple words:** one table is the guest book. The other is the list of ticket numbers, but only as fingerprints.

## 13. Migration and rollback

| Step | What happens |
|---|---|
| Before | Fresh backup, restored and compared, as in every release |
| Migration | V11 creates two empty tables. No existing table or row changes |
| Release with the switch off | Everything works as today. The tables stay empty |
| Switch on | Everybody signs in once |

| Way back | How | Effect |
|---|---|---|
| **1. Switch off** (first choice) | One variable | The page uses `/login` again, everybody signs in once. Ended sessions stay ended, because a token with a `sid` is always checked |
| **2. Old version** | Redeploy | **Old code does not know sessions.** It would accept an ended access token until its 15 minutes are over. In an emergency change `JWT_SECRET` too, otherwise wait 15 minutes |
| 3. Backup | Only for damaged data | |

The tables are never dropped in a rollback. **Tested in isolation on 27 December:** today's server starts normally on a MySQL 9.7.4 database that already has V11. Flyway only notes that the database is newer.

**In simple words:** we build the new door next to the old one. If it does not work, we use the old one again.

## 14. Railway Serverless

| Topic | Rule |
|---|---|
| Sleep | No timer in the page or the server keeps it awake. An idle tab is silent |
| Wake-up | A renewal waits for the wake-up like every other change. Last measured: 13.5 and 18.5 seconds. Vercel did not cut off the longer one |
| A sleeping server | Never looks like a sign-out |
| Sessions | In MySQL, so they survive sleep, restarts and releases |
| Cleanup | At sign-in, because the hourly job does not run during sleep |
| After a long break | All requests of the page share one wake-up and one renewal |
| Time limits | Compared with the clock at each request. Nothing has to run at the end of a session |

**In simple words:** the shop can sleep. Nobody loses the sign-in because of it.

## 15. Memory and performance

| Topic | Expectation | Limit for a release |
|---|---|---|
| Each request | One query by primary key for session, user and role, **instead of** today's search by e-mail | No query more than today: 10 for a new order |
| Renewal | One short transaction, about seven statements. Median 26 ms with 12 at once, on a laptop | Median under 100 ms in isolation |
| How often | At most every 15 minutes for each active tab | |
| Storage | About 0.32 KB for each token row with its indexes, measured with 59,800 rows. One person, 8 hours a day: about 70 KB in 7 days | |
| Server memory | No cache and no session in memory | No measurable increase, compared with the version before |
| Way through Vercel | No extra time seen in a first check with 9 requests for each way | Measured again in 7.3. More than 150 ms extra is a question for the owner |

No cache for the session check: a cached answer would let an ended session work a little longer.

**In simple words:** one short look into the guest book for each request, and it replaces a slower one.

## 16. Security requirements

| Threat | Protection |
|---|---|
| Copied access token | 15 minutes, ended by sign-out |
| Copied refresh token | Not readable by scripts, only over HTTPS, reuse ends the session, idle and absolute limit |
| Harmful script in the page | Cannot read the refresh token. **It can still act for the person while the page is open.** So the protection against such scripts stays important |
| Request from another website (CSRF) | On the three cookie routes: `SameSite=Strict`, exact `Origin`, CSRF token. A missing `Origin` is refused |
| Leaked database | Only digests of random values |
| Leaked logs | No token, cookie, digest or password in a log. A test reads the log |
| Prepared session (fixation) | A sign-in always creates a new session and a new CSRF token |
| Password guessing | `/session` and `/login` share one limit, for each address and e-mail |
| Leaked `JWT_SECRET` | Everything is open, as today. The answer is a new secret and ending all sessions |

Further rules: `Cache-Control: no-store` on all answers of these routes, constant-time comparison of digests, the calculation of tokens in one small class with its own tests, and the same message for every failed sign-in.

### The visitor's address (D11 and D13)

The login limit counts for each address and e-mail. So the server must know the address of the visitor.

**Result of the test on 27 December: with only a forwarding rule, the server does not see the visitor.** Railway writes the address of whoever connects to it, and that is then a computer of Vercel.

| Checked on a preview that is never merged | Result |
|---|---|
| Address in the server log for a demo sign-in through Vercel | **Wrong:** an address of Vercel, and another one at the next request |
| Invented address headers sent to Vercel | Replaced by Vercel. None came through |
| `x-vercel-forwarded-for`, the header of Vercel for the visitor | Correct for the computer, and it reaches a server outside Vercel |
| Two devices on separate connections: a computer, and an iPhone on mobile data | Vercel tells them apart: two different codes. The value of the phone was not compared with its real address |
| A cookie with the prefix `__Host-Http-` | Works in Chromium on the computer and on the iPhone |
| A secret header that Vercel adds | Arrives, and a value from outside is replaced |
| `Set-Cookie` from the server behind Vercel | Passes |
| Login limit on an isolated server | Works for each address. **With an address that a visitor may choose, it does not work** |

**What it would mean without a correction:** wrong passwords would be counted for changing addresses of Vercel. The limit would be weak, and a stranger could sometimes lock a known account.

**Correction (D13, approved on 27 December for the design):**

1. Vercel adds a secret header, `X-StockLedger-Proxy`, to every request that it forwards. The value is a protected variable, in no file. Vercel documents this way.
2. The server believes `x-vercel-forwarded-for` **only if** the secret is correct (compared in constant time) and both headers are there exactly once, with one valid address. It never looks up a name.
3. In every other case it uses the address of Railway, exactly as today. So scripts and direct requests keep working, and nobody can choose an address.
4. The secret is only on the two servers. It is never in the web app, in a file, in a log or in an error message. Its name has no `VITE_`, so the build cannot put it into the page, and a test searches the built files for it.

```mermaid
sequenceDiagram
  autonumber
  participant P as Visitor
  participant V as Vercel
  participant R as Railway
  participant S as Server
  P->>V: Sign-in, perhaps with an invented address
  V->>V: Replace the address, add the secret header
  V->>R: Forward
  R->>S: Railway adds the address of Vercel
  alt secret correct
    S->>S: Count for the address from Vercel's header
  else no or wrong secret
    S->>S: Count for the address from Railway, as today
  end
```

**What the server does in each case:**

| Case | Address that counts | Also |
|---|---|---|
| Secret correct | The visitor's, from Vercel's header | |
| No secret in the request (direct call, script) | From Railway, as today | |
| Wrong secret, or a header twice, or no valid address | From Railway, as today | One warning a minute at most, without any value |
| No secret set on the server | From Railway, as today | The headers are ignored. This is the way back |
| Secret on the server shorter than 32 characters | The server does not start | A weak secret must not go live unnoticed |
| During a change of the secret | The new **and** the previous one are accepted | See the [procedure](contracts/vercel-proxy.md#4-change-the-secret) |

A wrong secret never blocks a request. Sign-in keeps working, only the limit is weaker behind Vercel until it is corrected.

| Alternative | Why not |
|---|---|
| Believe the header without a secret | Everybody can call the server directly and invent an address |
| A list of Vercel's addresses | They change, and other customers of Vercel use them too |
| Count only by e-mail | Everybody could lock every known account |
| Own domain for web and server | Needs a purchase |

It is built and tested **before** the web app uses the forwarding (step 7.2 before 7.3). It needs one new variable on Vercel and one on Railway, each with its own approval.

**In simple words:** the doorman of the first building writes on a note who you are, and stamps it. The second building believes only notes with the stamp.

## 17. Tests

Written first, and seen failing for the right reason.

| Level | Content |
|---|---|
| Unit | One second before and after each limit with a fixed clock, token calculation, wrong key, demo lifetime |
| MySQL 8.0 and 9.7 | Rotation, 10 renewals at once give one successor, use after 9 and 10 seconds, successor already used, no second chance after any ending of section 7, setting 0 is strict, a repeat moves no time, revocation survives an error, password change at the same moment, cleanup, **every foreign key refuses a wrong row** |
| Visitor's address | Every row of the table in section 16, an invented address, two addresses in one header. The limit counts for each visitor. Neither log nor built files contain the secret |
| Routes | Each cookie route without and with a wrong CSRF token, foreign and missing `Origin`: 403 and nothing changed. `/login` sets no cookie. 405, 406, 413, 415 keep the common error form |
| Database away | 503, the controller never runs, the page keeps the session |
| Web app | One renewal for many requests, no request in an idle tab, renewal before sending, other person, sign-out in another tab, old server, kept order after a renewal |
| Three browsers **and a real phone** with HTTPS, isolated | Order after expiry gives exactly one order, reload during a renewal, lost answer, two tabs, offline sign-out, keyboard |
| Regression | All 453 server tests and 295 web tests, coverage gate, order pairs of BUG-007, 34 browser checks of BUG-010 |
| Comparison | Records, profit, roles and speed as in every release |
| Way back | Both ways on a restored backup |

## 18. Milestones and pull requests

One pull request for each step. Each merge needs its own yes.

| Step | Pull request | Content | Tasks | Goes live? |
|---|---|---|---|---|
| **7.0** | Documents | This specification, the measurements for D9 and the address test of D11 on a preview, which is not merged | T035, T036 | No |
| **7.1** | Server foundation | Switch (off), lifetimes, clock, V11, session service with rotation | T003 to T010, T013 | No. But from its merge on, **every later server release applies V11** |
| **7.2** | Server routes | Session check, four routes, CSRF, revocation, visitor's address (D13) | T011, T012, T014 to T020, T033, T034, T038 | **Server release with V11**, switch off, after a backup |
| **7.3** | One address | Forwarding rule with the secret header, on Vercel and in development. First the test of the real Vercel variable on a preview | T040, T027 | Yes, a merge publishes it. Before it the secret on both sides, after it one Vercel variable |
| **7.4** | Web app | Renewal, tabs, messages, kept order | T021 to T026, T029 | Yes, but it works as today while the switch is off |
| **7.5** | Proof | Checkout, three browsers, real phone, way back, documents | T028, T030 to T032, T039 | No |
| **7.6** | None | Switch on, sign-in by the owner as employee and administrator, comparison | T037 | **Railway variables**, after a backup |

**Order:** 7.1 → 7.2 → 7.3 → 7.4 → 7.5 → 7.6. Web app and server are never dependent on a release at the same moment:

| Web app | Server | Result |
|---|---|---|
| Old | New, switch off | As today |
| New | Old, or switch off | `/csrf` answers 401 (old) or 404 (off), and the page uses `/login` as today. No answer or a 5xx is not a sign of an old server: the page waits for the wake-up |
| Old, still open in a tab | Switch on | Signed out after 15 minutes. A reload loads the new page |
| New | Switch on | The new sessions |

## 19. Decisions for the owner

| # | Question | Status |
|---|---|---|
| **D9** | How is a lost renewal answer handled? | **Approved for the design on 27 December:** C with 10 seconds and the rules of section 9 |
| **D10** | Renew only when needed, before sending | Approved on 27 December |
| **D12** | Access 15 minutes, idle limit 24 hours, fixed end 7 days | Approved for the design on 27 December |
| **V11** | The two tables in [data-model.md](data-model.md) | Approved in principle. The migration itself is part of 7.1 and needs that approval |
| **D11** | Address test on a preview | Approved and done. It found a problem |
| **D13** | The server believes Vercel's address header only with a secret | **Approved for the design on 27 December.** The secret itself and both variables need their own approval. Without them, 7.3 must not go live |

**No design decision is open.** Each step, merge, release, migration and variable still needs its own yes.

Approved in principle on 27 December: protected cookies, `SameSite=Strict` and CSRF protection, ending the sessions of a disabled account at once, one person for each browser, safe change of the person, one renewal for several tabs. Unchanged: cart recovery, order keys, hidden purchase amounts, read-only demo.

## 20. Sources

- [RFC 9700, OAuth 2.0 Security Best Current Practice](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14), January 2025
- [RFC 10017, OAuth 2.0 for Browser-Based Applications](https://www.rfc-editor.org/rfc/rfc10017.html), August 2026
- [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Okta, refresh tokens](https://developer.okta.com/docs/guides/refresh-tokens/main/), [Auth0, rotation settings](https://auth0.com/docs/secure/tokens/refresh-tokens/configure-refresh-token-rotation), [Supabase, sessions](https://supabase.com/docs/guides/auth/sessions)
- [Vercel, rewrites](https://vercel.com/docs/routing/rewrites), [Vercel, request headers](https://vercel.com/docs/headers/request-headers), [Railway, public networking](https://docs.railway.com/networking/public-networking/specs-and-limits), [answers in Railway's forum about address headers](https://station.railway.com/questions/which-client-address-headers-does-the-ra-fb9e36d7)

StockLedger has its own sign-in and is not an OAuth server. The RFCs are used as guidance, not as a formal requirement.
