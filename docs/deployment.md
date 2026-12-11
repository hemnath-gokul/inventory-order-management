# Deployment Guide

Deploy the Inventory & Order Management System across a managed MySQL database + container host for the Spring Boot backend (**Render** or **Railway**), and static hosting (**Vercel**) for the React frontend.

---

## 1. Backend Deployment (Render or Railway + Managed MySQL)

### Managed MySQL Setup
1. Provision a **MySQL 8.0** database (e.g., Railway MySQL plugin, Aiven, PlanetScale/RDS, or Render external MySQL).
2. Create database `inventory_db` and an application DB user with schema migration privileges (`CREATE`, `ALTER`, `INDEX`, `SELECT`, `INSERT`, `UPDATE`, `DELETE`), because **Flyway (`V1`–`V7`) runs automatically on startup**.
3. Construct the JDBC URL:
   ```text
   jdbc:mysql://<DB_HOST>:<DB_PORT>/inventory_db?useSSL=true&requireSSL=true&serverTimezone=UTC
   ```

### Render (Web Service via Docker)
1. Create a new **Web Service** connected to your repository.
2. Configure build settings:
   - **Root Directory:** `backend`
   - **Runtime:** `Docker` (uses `backend/Dockerfile`)
   - **Health Check Path:** `/actuator/health`
3. Set all required **Environment Variables** for `prod`:
   | Variable | Value |
   | --- | --- |
   | `SPRING_PROFILES_ACTIVE` | `prod` |
   | `DB_URL` | `jdbc:mysql://<host>:<port>/inventory_db?useSSL=true&serverTimezone=UTC` |
   | `DB_USERNAME` | `<db-user>` |
   | `DB_PASSWORD` | `<db-password>` |
   | `JWT_SECRET` | Random 32+ character secret (`openssl rand -base64 48`) |
   | `JWT_EXPIRATION_MS` | `86400000` |
   | `ADMIN_EMAIL` | Your initial admin login email |
   | `ADMIN_PASSWORD` | Strong password (8+ chars, letter + digit) |
   | `CORS_ALLOWED_ORIGINS` | `https://<your-vercel-app>.vercel.app` |
   | `SWAGGER_ENABLED` | `false` |

> [!IMPORTANT]
> Startup will fail fast in `prod` if `JWT_SECRET` uses the `dev-only` placeholder or is shorter than 32 bytes, or if `CORS_ALLOWED_ORIGINS` uses `*`.

### Railway (Dockerfile + MySQL Service)
1. Create a Railway project with a **MySQL** service and a **GitHub Repo** service.
2. Set the backend service **Root Directory** to `backend` and expose port `8080`.
3. Map `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` from the MySQL service variables and add the same `prod` variables listed above (`SPRING_PROFILES_ACTIVE=prod`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ALLOWED_ORIGINS`, `SWAGGER_ENABLED=false`).
4. Set Healthcheck path to `/actuator/health`.

---

## 2. Frontend Deployment (Vercel)

1. Import your repository in **Vercel**.
2. Configure **Project Settings**:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **Environment Variable**:
   - `VITE_API_BASE_URL` = `https://<your-backend-service-url>` (no trailing slash)
4. Client-side routing fallback is already configured via [vercel.json](file:///c:/Inventory%20&%20Order%20Management%20System/frontend/vercel.json) so deep links like `/orders/42` or `/inventory` reload cleanly.
5. After Vercel assigns your production domain, update `CORS_ALLOWED_ORIGINS` on your backend host to include that exact `https://<domain>` origin and redeploy/restart the backend.

---

## 3. Post-Deploy Smoke Checks
1. Verify `GET https://<backend>/actuator/health` returns `{"status":"UP"}`.
2. Verify `GET https://<backend>/swagger-ui/index.html` returns `404` when `SWAGGER_ENABLED=false`.
3. Open `https://<frontend>` in a browser, log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, confirm Dashboard KPIs load, and verify response headers include `X-Request-Id` and security headers.
