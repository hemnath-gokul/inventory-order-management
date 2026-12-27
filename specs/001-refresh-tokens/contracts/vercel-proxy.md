# Prepared: same-origin API proxy (decision D1)

**Status: prepared, not applied.** `frontend/vercel.json` is unchanged on purpose: Vercel deploys `main` automatically, so merging that file is a live change. Apply this during task T027, on a preview deployment first.

## 1. `frontend/vercel.json`

The API rule must come first. The first matching rule wins. It is written as `routes`, because only they can add a header for the server. *(Changed on 27 December after the address test, see [D13](../architecture.md#the-visitors-address-d11-and-d13).)*

```json
{
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "https://<railway-api-host>/api/$1",
      "transforms": [
        {
          "type": "request.headers",
          "op": "set",
          "target": { "key": "x-stockledger-proxy" },
          "args": "$PROXY_SHARED_SECRET",
          "env": ["PROXY_SHARED_SECRET"]
        }
      ]
    },
    { "handle": "filesystem" },
    { "src": "/(.*)", "dest": "/index.html" }
  ]
}
```

`PROXY_SHARED_SECRET` is a protected variable on Vercel **and** on Railway, at least 32 random characters. The owner creates and enters it, it never appears in a chat. It is in no file and in no log, and it never gets a name with `VITE_`, because such variables become part of the public page. The test used a fixed value instead of a variable, so the variable is checked on a preview first (T040).

Vercel can follow the cache headers of the target. The API sends `no-store`. As a second safeguard, add the header `x-vercel-enable-rewrite-caching: 0` for `/api/:path*`, and check on the preview that it works.

## 2. Vercel environment variable

Set `VITE_API_BASE_URL` to an **empty value**, then redeploy. Deleting it is different: the app would fall back to `http://localhost:8080`.

## 3. `frontend/vite.config.ts`, for local development

```ts
server: { port: 5173, strictPort: true, proxy: { '/api': 'http://localhost:8080' } }
```

## 4. Change the secret

The server accepts two values: `PROXY_SHARED_SECRET` and, only during a change, `PROXY_SHARED_SECRET_PREVIOUS`.

| Step | Where | What |
|---|---|---|
| 1 | Railway | New value as `PROXY_SHARED_SECRET`, old one as `PROXY_SHARED_SECRET_PREVIOUS`, restart. Both are accepted |
| 2 | Vercel | New value, then a new deployment. A changed variable works only in a new deployment |
| 3 | Website | One demo sign-in. No warning about a wrong secret in the server log |
| 4 | Railway | Remove `PROXY_SHARED_SECRET_PREVIOUS`, restart. The old value is worthless. An older Vercel deployment still contains it, so do not go back to one without a new deployment |

**If the secret has leaked,** leave out the previous value: new value on Railway, then on Vercel. Between the two steps sign-in works, but the limit counts for addresses of Vercel.

**When?** After a leak, and when somebody with access to Vercel or Railway leaves. A leaked secret lets a stranger choose an address, so only the login limit is weaker. It opens no account and no data.

Each change needs the approval of the owner, because it changes production settings.

## Check on a preview before production

The variable is tested first with a throwaway value that exists only for previews and never on the live server (T040): the preview forwards to a small check function of its own, which only answers "correct" or "wrong".

- [x] `GET /api/health` returns JSON, not the web page.
- [ ] `Set-Cookie` reaches the browser with `HttpOnly`, `Secure`, `SameSite=Strict` and no `Domain`.
- [ ] A sign-in from the preview address passes the `Origin` allowlist (`CORS_ALLOWED_ORIGINS`).
- [x] The variable arrives as header, a value from the visitor is replaced, and neither its name nor its value is in the built files.
- [x] Two visitors have separate login limits. **The plain forwarding rule fails here**, tested on 27 December, so the server needs the secret header first.
- [x] A visitor cannot fake the address, neither through Vercel nor by calling the server directly.
- [x] The way through Vercel adds less than 150 ms.
- [ ] A request that waits for the wake-up of the server is not cut off.
- [x] API responses are not cached, and a CSV export still downloads.

### Result of T040, 27 December 2026

A temporary branch with a small check function, a random value only for this preview, and no request to the live server.

| Case | Answer of the check function |
|---|---|
| Vercel adds the variable | Correct |
| The visitor sends an own value, once or twice | Replaced, still correct |
| Vercel adds a wrong value, or the visitor calls the function with one | Wrong |
| No header | Absent |
| The variable does not exist in the project | Wrong, never accepted. The build does not fail, so a forgotten variable is seen only in the log of the server |

The build searched all public files for the value, its base64 form and its name, and found nothing. No answer and no function log had it. The behaviour of the real server for the same cases is tested in `ClientAddressTest`.

## Order and rollback

The server with D13 and the secret on both sides come first. Then add the rule. It is harmless while the site still calls Railway directly. Then change `VITE_API_BASE_URL`.

| Way back | How | Effect |
|---|---|---|
| **1. Web app** (always first) | Restore `VITE_API_BASE_URL`, redeploy | The page calls Railway directly, as today. The rule can stay |
| 2. Server | Remove `PROXY_SHARED_SECRET` on Railway, restart | Both headers are ignored, the address comes from Railway, as today |

**After step 7.6 the new sessions are switched off first.** Their cookie works only while page and server share one address.

**Never do 2 before 1.** While the page uses the forwarding, the limit would count for addresses of Vercel. An older server version has the same effect, so do 1 before it too.

**Two visitors on the whole way.** No wrong passwords are sent to the live server. The limit itself is tested on an isolated server with both headers. On the live way, one demo sign-in each from a computer and a phone must show two different addresses in the server log, before step 7.3 changes the variable of the page. This check needs its own approval.
