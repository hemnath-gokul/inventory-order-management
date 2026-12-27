# StockLedger — Inventory & Order Management System

[![CI](https://github.com/hemnath-gokul/inventory-order-management/actions/workflows/ci.yml/badge.svg)](https://github.com/hemnath-gokul/inventory-order-management/actions/workflows/ci.yml)

Full-stack inventory ledger, POS order fulfillment, low-stock alerting, and analytics platform built with **Java 21 / Spring Boot 4.2**, **MySQL 8 + Flyway**, and **React 18 + TypeScript + Material UI**.

---

## Problem Statement

Small retail and wholesale businesses often track stock, sales and supplier orders in spreadsheets. That leads to overselling when two people sell the last unit, no audit trail for stock changes, late reorders, and reports that disagree with invoices after prices change. StockLedger keeps inventory, customer orders and purchase orders in one transactional system: every stock change is recorded in a ledger, concurrent orders cannot oversell, and reports are built from price snapshots taken at checkout.

---

## Live Demo

- **Frontend (Vercel):** https://inventory-order-management-system-ashen-two.vercel.app
- **Backend API (Railway):** https://inventory-order-management-production-47578042.up.railway.app *(sleeps when nobody uses it; the first visit wakes it and the page shows the progress)*
- **Deployment Guide:** See [docs/deployment.md](docs/deployment.md) for Railway + Vercel setup steps.

### Try it in one click (no password)

1. Open the [live app](https://inventory-order-management-system-ashen-two.vercel.app). The first load can take 30–60 seconds while the free backend wakes up.
2. On the sign-in page, click **Try the demo**.
3. You are signed in as **Demo Recruiter**, a read-only account that sees everything an admin sees: dashboard KPIs with profit, orders, inventory and movement history, purchase orders, reorder suggestions, reports with CSV export, and the user list (staff emails masked).
4. Buttons that change data stay visible and explain why they are locked, and the API refuses every write from this account with `403 Forbidden`, so the demo data stays clean for the next visitor.

| Sign-in page with **Try the demo** | Read-only demo dashboard |
| :---: | :---: |
| ![Login with Try the demo](docs/screenshots/demo-login.png) | ![Demo dashboard](docs/screenshots/demo-dashboard.png) |

---

## Screenshots

Made with the sample data of the application, in version 2 of the design ("Stockroom").

| Dashboard (`ADMIN`) | New order |
| :---: | :---: |
| ![Dashboard with sales, stock value and products that need stock](docs/screenshots/dashboard.png) | ![New order with product tiles and a basket](docs/screenshots/new-order-pos.png) |

| Sales report | Dark theme |
| :---: | :---: |
| ![Sales report of 30 days with chart and totals](docs/screenshots/reports-sales.png) | ![Dashboard in dark](docs/screenshots/dashboard-dark.png) |

<details>
<summary>More: order panel, stock history, employee view, phone</summary>

| Order beside the list | History of one product |
| :---: | :---: |
| ![Order panel with lines, totals and print button](docs/screenshots/order-detail.png) | ![Stock account of a product](docs/screenshots/inventory-drawer.png) |

| Employee dashboard, without costs and profit | On a phone |
| :---: | :---: |
| ![Employee dashboard](docs/screenshots/employee-dashboard.png) | ![Dashboard, new order and orders on a phone](docs/screenshots/phone.png) |

</details>

The interface was planned first: [design system](specs/ui-001-console-redesign/design-system.md), [final design](specs/ui-001-console-redesign/final-design.md) and [plan](specs/ui-001-console-redesign/phase-8-plan.md).

---

## Key Features

- **Role-Based JWT Authentication & Security:** Stateless Bearer JWT login (`/api/auth/login`) with `ROLE_ADMIN`, `ROLE_EMPLOYEE` and read-only `ROLE_DEMO` access control (every write from the demo account is refused with `403`), MySQL-backed login rate limiting (`429` after repeated failures, persists across restarts), security headers, request correlation (`X-Request-Id`), and `Pageable` sort allowlists.
- **Catalog & User Management:** Full CRUD with server-side pagination, search, filtering, and soft deletes for Categories, Suppliers, Products, and Customers, plus Admin user provisioning and password resets.
- **Transactional Inventory Ledger:** All stock mutations go through `InventoryService` (`receiveStock`, `adjustStock`, `removeStock`) recording immutable `stock_movements` entries and defending against concurrent races via `@Version` optimistic locking and pessimistic row locks (`FOR UPDATE`).
- **Automated Low-Stock Notifications:** Dropping at or below `reorder_level` triggers a deduplicated `LOW_STOCK` notification (re-armed when restocked above threshold), shown in the notification bell with the next step beside it.
- **POS Order Lifecycle & Purchase Orders:** Cart checkout with server-side subtotal/discount/tax/total computation, immutable item price & cost snapshots, order completion/cancellation (restoring stock on cancel), printable invoices, and partial/full supplier purchase-order receiving.
- **Dashboard & Reports (`ADMIN`):** Figures of the day and the month compared with the period before, own SVG charts with a table for screen readers, top products, sales by category, low-stock watchlist, inventory valuation, and CSV exports (`sales-report.csv`, `inventory-valuation.csv`), hiding cost/profit figures from employees.
- **Interface:** Works from 320 px phones to wide screens, with the keyboard alone, and in light and dark. Filters and open details are part of the address, so every view can be shared and the back button works. Unsaved work is never lost without a question.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser (React 18 + MUI)"]
    Nginx["Frontend Container (Nginx :3000 -> :80)"]
    Filter["RequestIdFilter -> CORS & Security Headers -> LoginRateLimiter & JwtAuthFilter"]
    Controller["REST Controllers (/api/**)"]
    Service["Transactional Services + JaCoCo Verified Logic"]
    Repo["Spring Data JPA / Hibernate (validate)"]
    DB[("MySQL + Flyway")]
    Vercel["Live: Vercel (web app)"]

    Browser -->|"local, Docker"| Nginx
    Browser -->|"live demo"| Vercel
    Vercel -->|"API on Railway"| Filter
    Nginx -->|"/api/* proxy"| Filter
    Filter --> Controller
    Controller --> Service
    Service --> Repo
    Repo --> DB
```

---

## Database Schema (ER Diagram)

```mermaid
erDiagram
    roles ||--o{ users : grants
    categories ||--o{ products : groups
    suppliers ||--o{ products : supplies
    suppliers ||--o{ purchase_orders : fulfills
    users ||--o{ auth_sessions : signs_in
    auth_sessions ||--|{ refresh_credentials : renews_with
    users ||--o{ orders : creates
    users ||--o{ stock_movements : records
    users ||--o{ purchase_orders : creates
    customers ||--o{ orders : places
    products ||--o{ stock_movements : tracks
    products ||--o{ notifications : alerts
    orders ||--|{ order_items : contains
    products ||--o{ order_items : referenced_by
    purchase_orders ||--|{ purchase_order_items : contains
    products ||--o{ purchase_order_items : ordered_in
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Java 21, Spring Boot 4.2, Spring Security (JJWT 0.13), Spring Data JPA (Hibernate), Bean Validation, Lombok, Actuator, springdoc-openapi |
| **Database** | MySQL 8.0, also tested on 9.7, Flyway migrations (`ddl-auto=validate`) |
| **Frontend** | React 18, TypeScript, Vite, React Router, Axios, TanStack Query, Material UI v6, React Hook Form + Zod |
| **Testing & CI** | JUnit 5, Mockito, Testcontainers (MySQL 8), JaCoCo (`>= 70%` service coverage), Vitest + React Testing Library, GitHub Actions |
| **Containers** | Multi-stage Dockerfiles (`eclipse-temurin:21-jre-alpine`, `nginx:1.27-alpine`), Docker Compose |

---

## Quick Start

### Option A: One-Command Full Stack (Docker Compose)
Works immediately on a fresh clone (uses safe `dev` defaults if `.env` is omitted):

```bash
docker compose up --build
```

On Windows, prefer `.\scripts\docker-start.ps1`. It also checks the ports and rebuilds an image that no longer matches the code. Development mode, backups and troubleshooting are in the [Docker guide](docs/DOCKER_GUIDE.md).

- **Frontend (Nginx):** http://localhost:3000
- **Backend API:** http://localhost:8080
- **Swagger UI:** http://localhost:8080/swagger-ui/index.html
- **Actuator Health:** http://localhost:8080/actuator/health

Stop and clean up containers:
```bash
docker compose down
```

### Option B: Local Development (Hot Reload)

1. **Copy environment template (optional for dev):**
   ```bash
   cp .env.example .env
   ```
2. **Start MySQL container:**
   ```bash
   docker compose up -d mysql
   ```
3. **Run Backend (Maven):**
   ```bash
   # macOS / Linux
   cd backend && ./mvnw spring-boot:run

   # Windows PowerShell
   cd backend; .\mvnw.cmd spring-boot:run
   ```
4. **Run Frontend (Vite):**
   ```bash
   cd frontend
   cp .env.example .env
   npm install
   npm run dev
   ```
   Open http://localhost:5173.

---

## Environment Variables

| Variable | Default (`dev` / Compose) | Required in `prod` | Description |
| --- | --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `dev` | Yes (`prod`) | Active Spring Boot profile (`dev` enables DataSeeder & Swagger). |
| `DB_URL` | `jdbc:mysql://localhost:3307/inventory_db?...` (Compose overrides to `mysql:3306`) | Yes | JDBC connection string for MySQL 8. |
| `DB_USERNAME` | `inventory_user` | Yes | MySQL application username. |
| `DB_PASSWORD` | `inventory_password` | Yes | MySQL application password. |
| `JWT_SECRET` | Dev-only placeholder | **Yes** | 32+ byte HMAC key; dev placeholder is rejected in `prod`. |
| `JWT_EXPIRATION_MS` | `86400000` (24h) | No | JWT expiration lifetime in milliseconds. |
| `DEMO_TOKEN_MS` | As `JWT_EXPIRATION_MS` | No | Lifetime of a demo sign-in. |
| `AUTH_SESSIONS_ENABLED` | `false` | No | Sessions with a protected cookie, rotation and immediate sign-out. Built, not switched on yet. |
| `PROXY_SHARED_SECRET` | empty | Before sessions | At least 32 random characters, the same on Vercel. Only then the visitor's address from Vercel is believed. |
| `ADMIN_EMAIL` | `admin@inventory.local` | **Yes** | Seeded initial admin user email on empty DB. |
| `ADMIN_PASSWORD` | `Admin1234` | **Yes** | Initial admin password (min 8 chars, letter + digit). |
| `DEMO_ENABLED` | `false` (`true` in Compose) | No | Turns on the read-only **Try the demo** account and its public `/api/auth/demo` endpoints. |
| `DEMO_EMAIL` | `demo@stockledger.app` | No | Email of the demo account. Must not belong to a real user. |
| `DEMO_PASSWORD` | *(blank: random)* | No | Only if the demo account should also sign in through the normal form. Leave blank for button-only access. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:5173` | **Yes** | Comma-separated allowed browser origins (`*` disallowed). |
| `SWAGGER_ENABLED` | `true` (`false` in `prod`) | No | Enables `/swagger-ui` and `/v3/api-docs`. |
| `VITE_API_BASE_URL` | `http://localhost:8080` (`""` in Docker Nginx) | Yes (Vercel) | Frontend API base URL. |
| `BUSINESS_TIME_ZONE` | `Asia/Kolkata` | No | Backend. Decides when a business day starts, for "today", reports, date filters and document numbers. Docker Compose passes it to both the backend and the frontend. |
| `VITE_BUSINESS_TIME_ZONE` | `Asia/Kolkata` | No | Frontend build. Must match `BUSINESS_TIME_ZONE`. |

---

## Demo Credentials (`dev` Profile Only)

On first startup with `SPRING_PROFILES_ACTIVE=dev`, `AdminInitializer` creates the initial admin user and `DataSeeder` loads the sample Indian store (6 categories, 6 suppliers, 38 products priced in INR, 16 customers, 180 orders over the last 90 days, and 9 purchase orders):

- **Admin:** `admin@inventory.local` / `Admin1234`
- **Employee:** Create via **Users** UI (`ADMIN` only) or `POST /api/users`.
- **Read-only demo:** click **Try the demo** on the sign-in page (needs `DEMO_ENABLED=true`, which Docker Compose sets).

> [!WARNING]
> Automatic seeding is annotated with `@Profile("dev")` and never runs in `prod`. Never reuse dev passwords or `JWT_SECRET` in production environments.

In any environment, an admin can load the same sample data once from the **Load sample data** banner on the Dashboard (or `POST /api/admin/demo-data`; `GET` returns whether it is loaded). It reuses existing categories, suppliers and customers with the same name or email, keeps existing data, and returns `409` if it was already loaded. No Flyway migration is involved.

All money is shown in Indian rupees with Indian digit grouping (for example `₹1,23,456.00`).

---

## API Overview & Tooling

- **Interactive Swagger UI (dev):** http://localhost:8080/swagger-ui/index.html
- **OpenAPI Spec (dev):** http://localhost:8080/v3/api-docs
- **Postman Collection & Environment:** Import [inventory-order-management.postman_collection.json](docs/postman/inventory-order-management.postman_collection.json) and [inventory-local.postman_environment.json](docs/postman/inventory-local.postman_environment.json) into Postman (`Login` auto-populates `{{jwtToken}}`).
- **Deployment Guide:** See [docs/deployment.md](docs/deployment.md) for Railway (MySQL + backend) and Vercel (frontend) instructions.

### Resource Endpoints Summary
| Domain | Key Endpoints |
| --- | --- |
| Auth & Users | `POST /api/auth/login`, `GET\|POST /api/auth/demo` (public, read-only demo login), `GET /api/auth/me`, `POST /api/auth/change-password`, `/api/users/**` (`ADMIN`; `GET` also `DEMO`) |
| Catalog | `/api/categories/**`, `/api/suppliers/**`, `/api/products/**` (`GET`: all authenticated, write: `ADMIN`) |
| Inventory & Alerts | `POST /api/inventory/receive`, `POST /api/inventory/adjust` (`ADMIN`), `GET /api/inventory`, `GET /api/inventory/{id}/movements`, `/api/notifications/**` |
| Orders & Customers | `/api/customers/**`, `POST /api/orders`, `GET /api/orders/**`, `PATCH /api/orders/{id}/complete\|cancel` |
| Purchase Orders | `/api/purchase-orders/**`, `GET /api/suppliers/{id}/reorder-suggestions` |
| Dashboard & Reports | `GET /api/dashboard/summary`, `/api/reports/low-stock`, `/api/reports/{sales,top-products,sales-by-category,inventory-valuation}` + CSV exports (`ADMIN`) |

---

## Design Decisions & Security Hardening

- **Single Stock Mutation Authority (`InventoryService`) & Deadlock Prevention:** Products expose no direct quantity mutation on `PUT /api/products/{id}`. Multi-item order creation and cancellation acquire pessimistic row locks (`SELECT ... FOR UPDATE`) in **ascending `productId` order** to prevent circular deadlocks under concurrency, backed by `@Version` optimistic locking.
- **Immutable Financial Snapshots:** `order_items` persists `product_name_snapshot`, `sku_snapshot`, `unit_price`, and `cost_price_snapshot` at checkout time so future price edits never corrupt historical invoices or profit reports. Gross profit is net sales (after discount, without the collected tax) minus that cost, calculated in one place for the dashboard, reports and CSV.
- **Soft Deletes & Integrity Guards:** Deactivating categories or suppliers checks for active dependent products (`409 Conflict` if referenced) rather than cascading destructive deletes.
- **Flyway Schema Ownership:** `spring.jpa.hibernate.ddl-auto=validate` guarantees Hibernate only validates entity mappings against versioned migrations.
- **Security & Observability Hardening:** Added `CorsProperties` origin allowlist validation, `LoginRateLimiter` (`5` failed attempts / `15m` lock returning `HTTP 429`), explicit HTTP security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), `QueryUtils.sanitizePageable` sort allowlists (blocking arbitrary `?sort=passwordHash` probing), `prod` dev-secret rejection, `SWAGGER_ENABLED=false` in `prod`, `X-Request-Id` correlation in SLF4J MDC + ECS structured prod logs, and Actuator restricted to `/actuator/health` & `/actuator/info`.
- **Lost-Update Protection (Sprint 1, ADR-001):** `PUT /api/products/{id}` and `POST /api/inventory/adjust` accept an optional `expectedVersion`. If the product changed after the client read it, the API returns `HTTP 409 Conflict` instead of silently overwriting the other change. The frontend sends the version it displayed.
- **Idempotent Order Creation (Sprint 1, ADR-002):** `POST /api/orders` accepts an `Idempotency-Key` header. A retry with the same key and body returns the original order (`Idempotent-Replayed: true`) without removing stock again; the same key with a different body returns `HTTP 422`. A unique `(created_by, idempotency_key)` constraint keeps this correct even when duplicates arrive at the same moment, and a repeat that waited for the first request gets its order, not a wrong "not enough stock".

---

## Testing

```bash
# Backend: unit tests + Testcontainers MySQL 8 integration tests + JaCoCo 70% service coverage gate
cd backend
./mvnw clean verify      # (.\mvnw.cmd clean verify on Windows)

# Frontend: ESLint + Vitest + TypeScript/Vite build
cd frontend
npm run lint
npm test -- --run
npm run build
```

Backend integration tests use Testcontainers, so a running Docker daemon is required for `./mvnw clean verify`. CI runs both suites on every pull request and on pushes to `main`.

---

## Deployment

The live demo runs the backend and MySQL on Railway and the frontend on Vercel. Step-by-step instructions, including the required `prod` environment variables, are in [docs/deployment.md](docs/deployment.md). For self-hosting, `docker compose up --build` starts the full stack.

---

## Current Limitations

- Single-store, single-currency design: amounts are in Indian rupees (INR) and business dates use the `Asia/Kolkata` time zone by default (`app.business-time-zone`).
- Three fixed roles (`ADMIN`, `EMPLOYEE` and the read-only `DEMO`); no fine-grained permissions or multi-tenant support.
- The live site still uses a single access token (24h) in `sessionStorage`. Sessions with refresh-token rotation, a protected cookie and immediate sign-out are built and tested, but not switched on yet ([ADR-005](ARCHITECTURE_DECISIONS.md)).
- One tax rate for all products. No payment processing or email delivery of invoices.
- The demo backend runs on a free/trial tier and may take 30–60 seconds to wake up.

---

## Future Enhancements

- Switching on the finished sessions with refresh tokens.
- Multi-warehouse stock locations and transfers.
- Configurable currency, tax rules and time zone per store.
- Barcode scanning for the POS order screen.
- Email or webhook delivery of low-stock alerts.

Planned features are specified before they are built. See [docs/sdd/ROADMAP.md](docs/sdd/ROADMAP.md).

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for coding conventions, commit style and the pull request checklist.

## License

Released under the [MIT License](LICENSE).
