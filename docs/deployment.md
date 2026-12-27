# Deployment Guide (Railway + Vercel)

Step-by-step instructions to deploy the **Inventory & Order Management System** using **Railway** (MySQL 8 + Spring Boot backend) and **Vercel** (React + Vite frontend).

---

The live demo is meant to cost nothing. After the first setup, follow the [Railway Free guide](RAILWAY_FREE.md) for memory, sleeping and rollback.

## Architecture Overview

- **Railway:** Hosts a managed **MySQL 8** database and the Spring Boot backend built from [backend/Dockerfile](../backend/Dockerfile). All Flyway migrations apply automatically on first boot, and `DataSeeder` (`@Profile("dev")`) stays disabled in `prod`.
- **Vercel:** Hosts the static React/Vite SPA built from `/frontend`, with client-side route rewrites handled by [frontend/vercel.json](../frontend/vercel.json).

---

## 1. Backend & MySQL Deployment on Railway

### Step 1: Provision MySQL on Railway
1. Open [Railway](https://railway.app) → **New Project** → **Deploy MySQL**.
2. Wait for the MySQL service to initialize and expose reference variables (`MYSQLHOST`, `MYSQLPORT`, `MYSQLDATABASE`, `MYSQLUSER`, `MYSQLPASSWORD`).

### Step 2: Deploy the Backend Service
1. In the same Railway project, click **+ New** → **GitHub Repo** and select `hemnath-gokul/inventory-order-management`.
2. Open the backend service **Settings**:
   - **Root Directory:** `backend` (Railway automatically detects `backend/Dockerfile` as a multi-stage Docker build).
   - **Healthcheck Path:** `/actuator/health`
3. Under **Variables**, add all required `prod` environment variables:

| Variable | Value / Example | Notes |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod` | Activates `application-prod.yml`, ECS JSON logging, and strict secret validation; disables `DataSeeder`. |
| `DB_URL` | `jdbc:mysql://${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/${{MySQL.MYSQLDATABASE}}?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC` | References the Railway MySQL service over the private network (`jdbc:mysql://` prefix required; `allowPublicKeyRetrieval=true` avoids MySQL 8 handshake errors on private non-TLS connections). Avoid external TCP proxy connections unless inspecting the DB manually, as public TCP proxy traffic incurs egress charges. |
| `DB_USERNAME` | `${{MySQL.MYSQLUSER}}` | Managed MySQL username. |
| `DB_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` | Managed MySQL password. |
| `JWT_SECRET` | `<32+ char random secret>` | Generate locally (e.g. `openssl rand -base64 48`). App fails fast if missing, `< 32` bytes, or a dev placeholder. |
| `JWT_EXPIRATION_MS` | `3600000` (1h) or `86400000` (24h) | Token TTL in milliseconds. |
| `ADMIN_EMAIL` | `<your-admin-email>` | Initial `ROLE_ADMIN` account seeded on empty database. |
| `ADMIN_PASSWORD` | `<strong-password>` | Must be >= 8 characters with at least one letter and one digit. |
| `DEMO_ENABLED` | `true` | Shows **Try the demo** on the login page and creates the read-only `ROLE_DEMO` account on start-up. Set `false` to switch the demo off. |
| `DEMO_EMAIL` | `demo@stockledger.app` (optional) | Email of the demo account. Start-up refuses to reuse a real user's email. |
| `DEMO_PASSWORD` | *(leave unset)* | Optional. When unset the account gets a random password and is reachable only through the button. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` (before Vercel), then `https://<your-vercel-app>.vercel.app` | Required non-empty explicit origin(s) (`*` is rejected). Set a temporary valid origin before Vercel is created so `ProdSecretValidator` passes on first boot, then update after Step 2. |
| `SWAGGER_ENABLED` | `false` | Keeps `/swagger-ui` and `/v3/api-docs` disabled in production. Set `true` temporarily only while verifying `/swagger-ui/index.html`, then revert to `false`. |

> [!NOTE]
> Railway injects `PORT` automatically at runtime; `application-prod.yml` binds `server.port: ${PORT:8080}` and the Docker `HEALTHCHECK` probes `${PORT:-8080}`.

4. Under **Settings → Networking**, click **Generate Domain** and copy your backend URL (e.g. `https://<backend-service>.up.railway.app`).

---

## 2. Frontend Deployment on Vercel

1. Open [Vercel](https://vercel.com) → **Add New… → Project** and import `hemnath-gokul/inventory-order-management`.
2. Configure **Build & Output Settings**:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add the required **Environment Variable**:
   - **Key:** `VITE_API_BASE_URL`
   - **Value:** `https://<your-railway-backend-domain>` (no trailing slash)
4. Click **Deploy**. Client-side SPA route refreshes (such as `/orders/42` or `/inventory`) are automatically rewritten to `/index.html` by `frontend/vercel.json`.
5. Once Vercel assigns your production URL (`https://<your-app>.vercel.app`), set `CORS_ALLOWED_ORIGINS=https://<your-app>.vercel.app` in Railway **Variables** so Railway redeploys with the exact allowed origin.

---

## 3. Post-Deployment Verification

1. **Backend Health:** `GET https://<your-railway-backend>/actuator/health` returns `{"status":"UP"}`.
2. **Swagger Disabled in Prod:** `GET https://<your-railway-backend>/swagger-ui/index.html` returns `404`.
3. **SPA Deep Link Refresh:** Open `https://<your-vercel-app>/orders` and refresh the browser — should render the app without a Vercel `404`.
4. **End-to-End Login Check:** Sign in using `ADMIN_EMAIL` / `ADMIN_PASSWORD` and confirm Dashboard KPIs load cleanly (`X-Request-Id` header present on API responses).
5. **Update `README.md`:** Replace the placeholder URLs in the **Live Demo** section of [README.md](../README.md) with your live Vercel and Railway URLs.

## 4. Switching on browser sessions

Step 1 and the server release of step 2 were done on 27 December 2026. The secret and the later steps are open. The order matters, and each step needs a decision of its own. Details: [vercel-proxy.md](../specs/001-refresh-tokens/contracts/vercel-proxy.md).

1. Back up the database and test the restore. The server release added two tables (V11).
2. Release the server with `AUTH_SESSIONS_ENABLED=false`. Set the same `PROXY_SHARED_SECRET` (at least 32 random characters) on Railway and Vercel.
3. Publish `frontend/vercel.json`, then set `VITE_API_BASE_URL` to an **empty value** on Vercel and redeploy.
4. Check that two visitors appear with two addresses in the server log.
5. Set `AUTH_SESSIONS_ENABLED=true`. Everybody signs in once more.

**Way back:** set `AUTH_SESSIONS_ENABLED=false` first. Only then change `VITE_API_BASE_URL` back. Going back to an older server version also needs a new `JWT_SECRET`, because that version does not know that a session has ended.

**Changing the proxy secret:** put the new value into `PROXY_SHARED_SECRET` and the old one into `PROXY_SHARED_SECRET_PREVIOUS` on Railway, change Vercel and redeploy it, then remove the old value.
