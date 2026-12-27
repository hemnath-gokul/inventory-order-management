# Verification • PowerShell
From the repository root with Java 21, Docker running and Node 20 matching CI. Use disposable test services. Run each command separately and record failures. npm ci recreates node_modules.

```powershell
git status --short
git rev-parse HEAD
docker info
Push-Location backend
.\mvnw.cmd clean verify -B
Pop-Location
Push-Location frontend
npm ci
npm run lint
npm test -- --run
npm run build
Pop-Location
```

The backend tests must pass in any time zone. Run them a second time in UTC, like CI:

```powershell
$env:JAVA_TOOL_OPTIONS = '-Duser.timezone=UTC'
```

Clear it afterwards with `Remove-Item Env:JAVA_TOOL_OPTIONS`.

Repeat before and after changes. Use the repository's current local startup instructions (README, Quick Start). Docker Compose on port 3000 is same-origin. Vite on port 5173 is not, until T027 adds a proxy. With 001 implemented, test through the intended HTTPS proxy using a short test-only expiry and two independent browser profiles.

1. Sign in, reload, confirm current identity. Check cookie attributes without copying values.
2. Prepare an order for one unit. Allow access to expire, submit once, verify one order and one stock deduction. Compare the ledger with the starting count.
3. Open two tabs, expire access again and request data together. Confirm coordinated renewal. Verify logout reaches both tabs while the second profile stays active.
4. Change password through the API (there is no screen for it) and confirm all profiles must sign in again. Repeat with an admin password reset. Check disabled demo and read-only demo separately.
5. Simulate offline logout, reconnect and retry. Confirm no automatic re-entry. Rehearse rollback with disposable sessions.
6. Cut off the answer of a renewal, then reload within 10 seconds: still signed in. Use the old token again after 10 seconds: the session ends. Sign out or disable the account and use the old token within 10 seconds: refused (D9). Do this in three browsers and on a real phone. Leave a tab idle: no request leaves it (D10).
7. From another site, try to sign in, renew and log out through the cookie routes. Each must return 403. Then sign in with Postman through `/login` and confirm that no cookie is set and orders still work.
8. Record AC01–AC16 as passed, failed or blocked in docs/sdd/TESTING.md. Include automated evidence for cases not covered by the browser walkthrough.
