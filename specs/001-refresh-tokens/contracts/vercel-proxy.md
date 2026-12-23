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

## 2. Vercel environment variable

Set `VITE_API_BASE_URL` to an **empty value**, then redeploy. Deleting it is different: the app would fall back to `http://localhost:8080`.

## 3. `frontend/vite.config.ts`, for local development

```ts
server: { port: 5173, strictPort: true, proxy: { '/api': 'http://localhost:8080' } }
```

## Check on a preview before production

- [ ] `GET /api/health` returns JSON, not the web page.
- [ ] `Set-Cookie` reaches the browser with `HttpOnly`, `Secure`, `SameSite=Lax` and no `Domain`.
- [ ] A sign-in from the preview address passes the `Origin` allowlist (`CORS_ALLOWED_ORIGINS`).
- [ ] Two visitors have separate login limits. The limiter must see the visitor's IP, not Vercel's.
- [ ] A visitor cannot fake that IP by sending `X-Forwarded-For`.
- [ ] API responses are not cached, and a CSV export still downloads.

## Order and rollback

Add the rule first. It is harmless while the site still calls Railway directly. Then change the variable. To go back, restore the variable and redeploy. The rule can stay.
