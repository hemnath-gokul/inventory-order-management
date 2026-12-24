# Infrastructure: run on Railway Free

**ID:** INFRA-002. **Created:** 2026-12-24, on top of INFRA-001 (`f0a978c`).

## Problem

The live demo must cost nothing. Railway Free gives each service 0.5 GB of memory and $5 of usage a month. When the $5 is used, the services stop.

On 2026-12-24 the live backend used 540 MB and MySQL 416 MB, all day and night. Always on, that costs about $9.70 a month, and the backend does not fit. Railway can put a service to sleep, but only when it sends nothing for 5 to 10 minutes. The backend kept database connections open, so neither service could sleep.

## Requirements

- **RF-01** Backend and MySQL each stay below 0.5 GB under load, with room to spare.
- **RF-02** With no visitors, both send nothing, so both can sleep.
- **RF-03** The backend starts even if MySQL is still waking. Requests work again without a restart when MySQL returns.
- **RF-04** While the database is unavailable, the answer is 503 with a clear message. Nobody is signed out.
- **RF-05** The frontend explains the wait, shows progress and offers a retry.
- **RF-06** A login or an order is sent once, however long the wait.
- **RF-07** Nothing keeps the server awake on purpose.
- **RF-08** Work planned for a fixed time still happens on a server that sleeps.
- **RF-09** Login rules, demo restrictions, CORS checks and data are unchanged. No database migration.
- **RF-10** A request belongs to the session it was made in. When that session ends, a waiting request is not sent, a failed read is not repeated, and a late answer neither reaches the next user nor signs them out. The data of the last user is removed from the browser's memory.

## Decisions

See [ADR-004](../../ARCHITECTURE_DECISIONS.md). Settings and steps: [Railway Free guide](../../docs/RAILWAY_FREE.md).

## Measurements

Local, 2026-12-24, 500 MB and 1 CPU per container, MySQL 9. Memory in MiB.

| | Before | After |
|---|---|---|
| Backend, idle | 366 | 265 |
| Backend, 10 users | 426, peak 480 | 289, peak 289 |
| Backend, 40 users | Not run | 282, peak 284 |
| Backend start | 22.9 s | 8.0 to 13.4 s |
| MySQL, idle | 332 | 137 to 188 |
| MySQL, 10 users | 361, peak 441 | 207 to 211, peak 233 |

On Railway itself, the old version needed 22.3 s to start on 2026-12-20. That is close to the local value. The new version is measured below.

No run reached the limit. Speed under load stayed the same, about 100 ms for a typical request with 10 users.

One extra run also counted every program file in the backend's memory, as a new cloud computer may do. Memory reached the 500 MiB limit, but 312 MiB was real use and the rest was file cache that the system gives back. Nothing was stopped, and the typical request took 95 ms.

## On Railway itself

Measured on 2026-12-24 with commit `c865a61`, still on the trial, which allows 1 GB per service. Memory in MB, as Railway shows it.

| | Before | After |
|---|---|---|
| Backend memory | 545 | 433 to 447 |
| MySQL memory | 427 | 246 to 283 |
| Backend start | 22.3 s | 9.1 s with MySQL awake, 12.9 and 13.9 s with MySQL asleep |
| MySQL start | | About 2 s |
| Backend asleep after the last request | Never | About 6 to 7 minutes |
| MySQL asleep after the last use | Never | About 7 to 10 minutes |
| Page ready, both asleep | | 20.5 s signed in, 17.2 s on the sign-in page |

- Both wake-ups: waking message shown, one health check, no request sent twice, nothing in the browser console. The demo session survived the sleep. A double click on "Try the demo" sent one sign-in.
- MySQL shut down cleanly before both sleeps.
- All business records were the same before the deployment, after each step and after both wake-ups. Only the "updated" time of the demo account changes, at every start of the backend.

## Checks

| Check | Result |
|---|---|
| `mvnw clean verify`, in Asia/Kolkata and in UTC | 168 of 168 each time, coverage gate met |
| Frontend types, lint, tests, build | Passed, 109 of 109 tests |
| User changes while the server wakes | The waiting order is not sent. Before RF-10, it was sent with the token of the next user |
| Browser: order placed, signed out, employee signed in, all while the server slept | Order not sent, message shown, only the employee's own requests followed |
| Sign-in, demo, dashboard, 7 reports, orders, repeated order, cancel, demo write refused | 19 of 19 checks passed through the stand-in |
| No visitors for 5 minutes | Both stopped sending and were put to sleep |
| Wake-up with both asleep, first request refused | Ready after 9.4 s, demo dashboard after 9.8 s |
| Wake-up with both asleep, first request held | Ready after 8.2 s, demo dashboard after 8.8 s |
| Only MySQL asleep | Answer after 2 s |
| MySQL killed suddenly | Back in 5 s, same rows |
| 30 wrong logins at once | All 401. Before: 25 answered 500 |
| Browser, both asleep | Waking message, then the page. One health check at a time, one demo login, session kept |
| Browser, server gone for 3 minutes | "Try again" is offered and works, session kept |

The stand-in is a small local program that stops a container after five minutes without outgoing traffic and starts it on the next request.

## Limits

- Memory on the Free plan itself is not measured yet. It allows 0.5 GB, so Java reserves a smaller heap there than in the trial.
- The first visitor after a quiet period waits.
- Any visitor wakes the server, including search engines and scanners.
- The low-stock check runs at 02:00 only if the server is awake. It also runs after every start.
- The login limit was already saved in the database, so sleeping does not reset it.
