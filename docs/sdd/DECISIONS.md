# Decisions

Planning decisions and their status. When a decision is built, add it to [ARCHITECTURE_DECISIONS.md](../../ARCHITECTURE_DECISIONS.md) as the next ADR (ADR-005 is free) and link it here. Feature 001 does this in task T032.

**Constitution 1.0.0** was ratified by the owner on 2026-12-24. The seven principles are as proposed. Amendment rules were added under Governance.

| ID | Decision | Status |
|---|---|---|
| SDD-01 | Keep the modular application. Reuse MySQL for session state to avoid a new service. Measure the added lookup cost. | Accepted with D1 to D8, 2026-12-24 |
| SDD-02 | Prefer a same-origin API proxy. Confirm proxy cookie handling before rollout. | Accepted by the owner 2026-12-23. Prepared, not applied |
| SDD-03 | Revoke individual browser sessions immediately. Changing a password revokes all sessions. Demo stays access-only. | Accepted by the owner 2026-12-23, including admin resets |
| SDD-04 | Use GitHub Spec Kit 1.5.1 for templates and `/speckit-*` commands. | Installed. Accepted 2026-12-24 |
| SDD-05 | `BusinessClock` is the only source of "today". Storage stays UTC. A date filter without a zone means business time. | Implemented 2026-12-23. [BUG-001](../../specs/bug-001-business-day/spec.md) |
| SDD-06 | Text in CSV exports is made formula-safe with a leading apostrophe. | Implemented 2026-12-23. [BUG-002](../../specs/bug-002-csv-formula-safety/spec.md) |
| SDD-07 | Upgrade Vite, Vitest and jsdom by major version. Defer `zod` 4. | Implemented 2026-12-23. The `zod` part was replaced on 2026-12-24 by the upgrade in [DEPS-001](../../specs/deps-001-zod-4/spec.md) |
| SDD-08 | One Compose project, `stockledger`, for every copy of the repository. Images carry their commit, and scripts rebuild outdated ones. | Implemented 2026-12-24. [INFRA-001](../../specs/infra-001-docker-environment/spec.md) |
| SDD-09 | Client mistakes get a 4xx in the existing `ErrorResponse` shape, from `GlobalExceptionHandler`. Security allows the server's internal second pass to `/error`, so an error is not hidden behind a false 401. Whole-number fields refuse decimals. | Implemented 2026-12-24. [BUG-003](../../specs/bug-003-http-errors/spec.md) |
| SDD-10 | Until Spring Boot 4, security fixes for libraries that Spring Boot manages come through version properties in `pom.xml`, always for a whole library family and always listed in [DEPENDENCIES.md](DEPENDENCIES.md#java-libraries). | Implemented 2026-12-24, [DEPS-002](../../specs/deps-002-java-patches/spec.md). Ended 2026-12-26: Spring Boot 4 is live and the properties are deleted |
| SDD-11 | UI-001 uses the direction Dark Sidebar with a level and its mark as the sign, on MUI 6, with all values in one theme. | Direction approved by the owner 2026-12-25. Not built. [UI-001](../../specs/ui-001-console-redesign/spec.md#decisions-of-the-owner) |

## Feature 001

| ID | Decision | Status |
|---|---|---|
| D1 | Same-origin Vercel proxy, for preparation and local verification only | Accepted 2026-12-23 |
| D2 | 15-minute access token, 7-day absolute session | Accepted 2026-12-23 |
| D3 | Demo login keeps its current duration | Accepted 2026-12-23 |
| D4 | Admin reset revokes all of that user's sessions | Accepted 2026-12-23 |
| D5 | Postman and scripts use access tokens only | Accepted 2026-12-24 |
| D6 | CSRF token and strict origin check on browser sign-in, renewal and logout. A separate cookie-free route for API clients | Accepted 2026-12-24. Supersedes the draft that left sign-in out |
| D7 | Cart saving is not part of 001. Never restore another user's cart | Accepted 2026-12-24, in the backlog |
| D8 | Repeat only orders, with the original key, identical content, same user and same session | Accepted 2026-12-24 |
| D9 | A lost renewal answer: the same new token again, 10 seconds, four conditions. No second chance once the session has ended. Strict rotation stays a setting. Checked in several browsers and on a real phone before it is switched on | Approved 2026-12-27 for the design |
| D10 | Renew only when a person needs it, no timer | Approved 2026-12-27 |
| D11 | Check the visitor's address on a preview, without purchases or disturbing tests | Done 2026-12-27. It led to D13 |
| D12 | Idle limit of 24 hours, in addition to 7 days | Approved 2026-12-27 |
| D13 | The server believes Vercel's address header only with a secret that Vercel adds. In every other case as today. The secret can be changed without a break | Approved 2026-12-27 for the design. Creating the secret and both variables needs its own approval |
| V11 | Two new tables for sessions | Approved in principle 2026-12-27. The migration belongs to step 7.1 |

The reasoning is in [research.md](../../specs/001-refresh-tokens/research.md).

For each accepted decision record the date, rationale, alternatives, consequences and any superseded decision.

## SDD-04: how Spec Kit was added

It was run once from the pinned official release, without installing anything permanently:

```powershell
uvx --python 3.12 --from git+https://github.com/github/spec-kit.git@v1.5.1 specify init --here --force --non-interactive --ignore-agent-tools --integration claude --script py --integration-options="--events false --no-model-invocation"
```

- **Python scripts**, because the default Windows scripts need PowerShell 7.
- **No event hooks**, and the commands run only when a person types them.
- `.specify/` is shared in Git. `.claude/skills/` is ignored by this repository, so each developer runs the command once per clone. It resets files that Spec Kit manages, so check `git diff` afterwards, especially the constitution.
- Spec Kit asks for Python 3.11 or newer. The two scripts tried here also ran on 3.10.
