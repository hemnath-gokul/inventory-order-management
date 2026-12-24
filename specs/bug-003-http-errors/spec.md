# Bug fix: clear HTTP errors for client mistakes

**ID:** BUG-003 (audit item P8). **Created:** 2026-12-24, against `44bcd5b`. **Status:** done, see [Results](#results). Merged in [pull request 39](https://github.com/hemnath-gokul/inventory-order-management/pull/39). The backend is not deployed yet

## Problem

When a request is wrong, the API often answers `500 An unexpected error occurred`. That tells the caller the server is broken, hides what to correct, and fills the log with stack traces. In two cases a signed-in user gets `401`, which makes the web app sign them out.

## Behavior before the fix

Measured on `44bcd5b` with a local server and a disposable MySQL 8.0, signed in as an administrator unless stated.

| Case | Example | Before | Expected |
|---|---|---|---|
| Invalid enum: order, stock, movement or purchase order status, report grouping | `GET /api/orders?status=abc` | 500 | 400 |
| Invalid or too large number, in a parameter or in the address | `?customerId=abc`, `/api/orders/abc` | 500 | 400 |
| Invalid boolean | `GET /api/products?active=maybe` | 500 | 400 |
| Invalid or impossible date | `?from=yesterday`, `?from=2026-02-30` | 500 | 400 |
| Date after the year 9999 in a report, a filter or a purchase order | `?from=+999999999-01-01` | 500 | 400 |
| Page number beyond the limit, on every list | `?page=2147483647&size=100` | 500 | 400 |
| Missing, empty, `null` or malformed body | `POST /api/orders` with `{"items":[` | 500 | 400 |
| Wrong JSON type | `{"items":[{"productId":"abc"}]}` | 500 | 400 |
| `null` inside a list | `{"items":[null]}` | 500 | 400 |
| Decimal for a whole number | `{"productId":1,"quantity":1.7}` | **201, and 1 piece is saved** | 400 |
| Unsupported method | `DELETE /api/orders` | 500 | 405 with `Allow` |
| Unsupported or missing content type | `Content-Type: text/plain` | 500 | 415 |
| Response type not available | `Accept: application/xml` | **401** | 406 |
| Unreadable `Accept` header | `Accept: nonsense` | 500, empty | 406 |
| Address refused by Spring Security's firewall | `GET /api/orders;a=1`, `GET /api//orders` | **401** | 400 |

Correct already, and kept:

| Case | Answer |
|---|---|
| Unknown address, or an ID that does not exist | 404 |
| DTO validation | 400 with `fieldErrors` |
| Unsupported sort field or direction, unreadable date-time filter, reversed or too long date range, `limit` out of range | 400 |
| `page=abc`, `page=-1`, `size=-5` | 200 with the default or nearest allowed value |
| Empty optional filter, such as `status=` | 200, no filter |
| Not signed in | 401, before anything else is read |
| Demo account and any write method | 403, before anything else is read |
| Not enough stock, reused idempotency key, too many logins, no database | 409, 422, 429, 503 |

No endpoint has a required query parameter today. The rule for one is added and tested on a small test controller, so a future endpoint does not start with a 500.

## Root causes

1. `GlobalExceptionHandler` has no rule for the exceptions Spring MVC raises before a controller runs, so the catch-all for `Exception` answers 500.
2. An error answer was itself subject to the `Accept` header. When the caller refused JSON, writing the error failed too.
3. An error that leaves Spring MVC, or is raised by a filter, is sent by Tomcat to the internal address `/error`. That second pass has no signed-in user, so security answered 401 and hid the real status.
4. Page numbers and years have no upper limit, so the database layer fails instead.
5. `@Valid` on a list does not check for `null` entries.
6. Jackson, which reads JSON, rounds decimals down for whole-number fields by default.

## Requirements

- **HE-01** A value that cannot be read returns 400. The message names the parameter or JSON field and says what is allowed.
- **HE-02** A missing or unreadable body returns 400.
- **HE-03** An unsupported method returns 405 with an `Allow` header.
- **HE-04** An unsupported request content type returns 415.
- **HE-05** An unavailable response type returns 406, never 401.
- **HE-06** A refused address returns 400, never 401.
- **HE-07** A page number or date the database cannot hold returns 400.
- **HE-08** A `null` list entry returns 400 with `fieldErrors`.
- **HE-09** A decimal for a whole-number field returns 400 and saves nothing.
- **HE-10** Real failures still return 500, and an unavailable database 503. Neither signs anyone out.
- **HE-11** Swagger describes the error answer.

Quality rules:

- **HQ-01** Every error has the `ErrorResponse` shape and an `X-Request-Id` header.
- **HQ-02** No message contains the rejected value, a Java class name, SQL, a stack trace, a file path or a connection detail.
- **HQ-03** Security still runs first: 401, then the demo account's 403, then the request is read.
- **HQ-04** Client mistakes do not write a stack trace to the log.
- **HQ-05** No new dependency, no database migration, no change to the business rules.

## Acceptance criteria

1. Every row in the first table returns its expected status, in the `ErrorResponse` shape.
2. Every row in the second table is unchanged.
3. The result is checked separately as administrator, employee, demo account and signed out.
4. The number of stored records is the same before and after all wrong requests.
5. A real server is used for HE-05, HE-06 and HE-10, because `MockMvc` does not perform the second pass to `/error`.

## Error contract

```json
{
  "timestamp": "2026-12-24T14:00:00Z",
  "status": 400,
  "message": "Invalid value for 'status'. Use one of: PENDING, COMPLETED, CANCELLED.",
  "path": "/api/orders"
}
```

`fieldErrors` is present only for DTO validation, as before.

| Status | Meaning |
|---|---|
| 400 | The request is invalid or malformed |
| 401 | Sign in first |
| 403 | Signed in, but not allowed |
| 404 | No such record or address |
| 405 | The address exists, but not for this method. See `Allow` |
| 406 | The address cannot answer in the requested format |
| 409 | Conflict with the current data, such as not enough stock |
| 415 | Send the body as `application/json` |
| 422 | The idempotency key was used for a different order |
| 429 | Too many failed logins. See `Retry-After` |
| 500 | Unexpected failure in the server |
| 503 | The database is not available. See `Retry-After` |

### Compatibility

- Valid requests and their answers do not change.
- **One stricter rule:** `2.0` for a whole-number field was accepted and is now refused, like `1.7`. The web app never sends it. JavaScript writes the number as `2`.
- An employee who sends an *unreadable* request to an administrator-only address gets 400 instead of 403. It was 500 before. DTO validation already worked this way. Nothing runs, because the role is checked before the method body.

## Design

| Part | Change |
|---|---|
| `GlobalExceptionHandler` | Six new rules: type mismatch, unreadable body, missing parameter, unsupported method, unsupported content type, unavailable response type. Error answers are always JSON. |
| `SecurityConfig` | The internal second pass for errors is allowed. A direct request to `/error` still needs a sign-in. |
| `ApiErrorAttributes` (new) | Gives errors from that second pass the `ErrorResponse` fields. |
| `QueryUtils`, `BusinessClock` | Upper limits for page number and year. |
| Three order DTOs | `@NotNull` on list entries. |
| `application.yml` | `accept-float-as-int: false`. |
| `OpenApiConfig` | Adds `ErrorResponse` to every operation. |

The limits are not business rules. MySQL dates end at the year 9999, and Spring Data cannot skip more than 2,147,483,647 rows.

`ResponseEntityExceptionHandler`, Spring's ready-made base class, was considered. It answers in a different format (`ProblemDetail`) and covers exceptions this class already handles, so the existing style with a few rules is smaller.

## Regression tests

| Test | Covers |
|---|---|
| `HttpErrorResponsesIntegrationTest` | HE-01 to HE-04, HE-07 to HE-09, HE-11, HQ-01 to HQ-03, four kinds of user |
| `HttpErrorsOnRealServerTest` | HE-05, HE-06, HE-10 |
| `GlobalExceptionHandlerTest` | Missing parameter, and failures that must stay 500, 503 or 409 |
| `QueryUtilsTest`, `BusinessClockTest` | HE-07 at the exact limits |

## Results

Measured on 2026-12-24 with the code from commit `3068302`.

| Check | Result |
|---|---|
| Failing tests first | 78 of the 107 tests in the changed classes failed before the fix |
| Maven clean verify, UTC and Asia/Kolkata | 253 of 253 in each. It was 168 |
| Coverage gate | Met. See [TESTING.md](../../docs/sdd/TESTING.md#phase-6) |
| The same 95 requests to a real server, before and after | 55 answers changed. `500`: 49 before, 0 after |
| The second table above | Unchanged |
| Stored records | The same numbers before and after |
| Stack traces in the log | None for these requests |
| Database paused while saving, in a browser | 503 with a clear message. The user stayed signed in and kept what they had typed |
| Docker image | Builds. The memory settings and the Dockerfile are not changed |

### Limits

- Tomcat itself refuses a few malformed addresses, such as `/api/orders/%zz`, before the application sees them. The answer is a correct 400, but as a plain HTML page.
- `page=abc` still falls back to the first page instead of an error. This was so before and is kept.
- Receiving about two billion pieces at once, or an order total above 9,999,999,999.99, still returns 500. These are missing business limits, so they are in the [backlog](../../BACKLOG.md) as BUG-004 and not decided here.

## Rollback

Revert the commits. There is no data or configuration to restore. The decimal rule is a commit of its own and can be reverted alone.

## Checklist

- [x] T1 Record today's answers
- [x] T2 Failing tests
- [x] T3 Rules in `GlobalExceptionHandler` (HE-01 to HE-05)
- [x] T4 Second pass for errors (HE-06, HE-10)
- [x] T5 Limits and list entries (HE-07, HE-08)
- [x] T6 Decimals (HE-09)
- [x] T7 Swagger (HE-11)
- [x] T8 Full verification in UTC and Asia/Kolkata, and the measurements repeated
- [x] T9 Project records
