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

`PROXY_SHARED_SECRET` is a protected variable on Vercel **and** on Railway, at least 32 random characters. The owner enters it. It is in no file and in no log. The test used a fixed value instead of a variable, so check the variable on the preview.

Vercel can follow the cache headers of the target. The API sends `no-store`. As a second safeguard, add the header `x-vercel-enable-rewrite-caching: 0` for `/api/:path*`, and check on the preview that it works.

## 2. Vercel environment variable

Set `VITE_API_BASE_URL` to an **empty value**, then redeploy. Deleting it is different: the app would fall back to `http://localhost:8080`.

## 3. `frontend/vite.config.ts`, for local development

```ts
server: { port: 5173, strictPort: true, proxy: { '/api': 'http://localhost:8080' } }
```

## Check on a preview before production

- [ ] `GET /api/health` returns JSON, not the web page.
- [ ] `Set-Cookie` reaches the browser with `HttpOnly`, `Secure`, `SameSite=Strict` and no `Domain`.
- [ ] A sign-in from the preview address passes the `Origin` allowlist (`CORS_ALLOWED_ORIGINS`).
- [ ] Two visitors have separate login limits. **The plain forwarding rule fails here**, tested on 27 December, so the server needs the secret header first.
- [ ] A visitor cannot fake the address, neither through Vercel nor by calling the server directly.
- [ ] The way through Vercel adds less than 150 ms.
- [ ] A request that waits for the wake-up of the server is not cut off.
- [ ] API responses are not cached, and a CSV export still downloads.

## Order and rollback

The server with D13 and the secret on both sides come first. Then add the rule. It is harmless while the site still calls Railway directly. Then change the variable. To go back, restore the variable and redeploy. The rule can stay.
