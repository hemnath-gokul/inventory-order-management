# Prepared: same-origin API proxy (decision D1)

**Status: prepared, not applied.** `frontend/vercel.json` is unchanged on purpose: Vercel deploys `main` automatically, so merging that file is a live change. Apply this during task T027, on a preview deployment first.

## 1. `frontend/vercel.json`

The API rule must come first. The first matching rule wins.

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://<railway-api-host>/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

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
- [ ] Two visitors have separate login limits. The limiter must see the visitor's IP, not Vercel's. The limit counts for each address **and e-mail**, so with one shared address a stranger could lock an account for its owner. The steps of this test (D11) are in [architecture.md](../architecture.md#16-security-requirements), and it comes **before** the first code.
- [ ] A visitor cannot fake that IP by sending `X-Forwarded-For`.
- [ ] The way through Vercel adds less than 150 ms.
- [ ] A request that waits for the wake-up of the server is not cut off.
- [ ] API responses are not cached, and a CSV export still downloads.

## Order and rollback

Add the rule first. It is harmless while the site still calls Railway directly. Then change the variable. To go back, restore the variable and redeploy. The rule can stay.
