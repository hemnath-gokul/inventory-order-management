# Master Implementation Plan (Phase 1 – Phase 8 & Cloud Deployment)

Technical blueprint for **StockLedger — Inventory & Order Management System**, structured phase by phase from baseline Maven/Spring Boot setup through React UI, production hardening, and Railway + Vercel deployment.

---

## System Architecture Overview

```mermaid
flowchart LR
    Browser["Browser (React 18 + MUI + Recharts)"]
    Host["Vercel SPA / Docker Nginx"]
    Filter["RequestIdFilter -> CORS & Security Headers -> LoginRateLimiter & JwtAuthFilter"]
    Controller["REST Controllers (/api/**)"]
    Service["Transactional Services"]
    Repo["Spring Data JPA / Hibernate (validate)"]
    DB[("MySQL 8.0 + Flyway V1–V7")]

    Browser --> Host
    Host --> Filter
    Filter --> Controller
    Controller --> Service
    Service --> Repo
    Repo --> DB
```

---

## Phase 1: Project Setup & Shared Infrastructure
- **Goal:** Scaffold the Spring Boot 3.4 / Java 21 Maven backend under `/backend` (`com.inventory:inventory-management`) without Spring Security or business logic yet.
- **Configuration & Env:**
  - Profiles `dev` (default) and `prod` via [application.yml](../backend/src/main/resources/application.yml), `application-dev.yml`, and [application-prod.yml](../backend/src/main/resources/application-prod.yml) using `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`.
  - `spring.jpa.hibernate.ddl-auto=validate`, `spring.jpa.open-in-view=false`, `.env.example`, and `.gitignore`.
- **Schema & Entities:**
  - Flyway `V1__baseline.sql` creating `categories` (`id`, `name`, `description`, `active`, `created_at`, `updated_at`).
  - `BaseEntity` (`@MappedSuperclass` with JPA auditing) and `Category` entity proving schema-entity alignment.
- **Shared Cross-Cutting Layer:**
  - `ApiResponse` / `ErrorResponse` DTOs, `ResourceNotFoundException`, and [GlobalExceptionHandler.java](../backend/src/main/java/com/inventory/exception/GlobalExceptionHandler.java).
  - [CorsConfig.java](../backend/src/main/java/com/inventory/config/CorsConfig.java) allowing `http://localhost:5173`, [OpenApiConfig.java](../backend/src/main/java/com/inventory/config/OpenApiConfig.java) for Swagger UI, and `GET /api/health` (`HealthController`).
- **Containers & Tests:** Root [docker-compose.yml](../docker-compose.yml) with MySQL 8 (`inventory_db`), `@SpringBootTest` context check, and `@WebMvcTest` health check.

---

## Phase 2: Authentication, JWT & User Management
- **Goal:** Add stateless JWT authentication and Role-Based Access Control (`ROLE_ADMIN`, `ROLE_EMPLOYEE`).
- **Schema:** Flyway `V2__users_and_roles.sql` creating `roles` (seeded `ROLE_ADMIN`, `ROLE_EMPLOYEE`) and `users` (`full_name`, `email`, `password_hash`, `role_id`, `enabled`, timestamps).
- **Security Pipeline:**
  - [SecurityConfig.java](../backend/src/main/java/com/inventory/config/SecurityConfig.java), [JwtAuthenticationFilter.java](../backend/src/main/java/com/inventory/config/JwtAuthenticationFilter.java), `RestAuthenticationEntryPoint` (`401`), `RestAccessDeniedHandler` (`403`), and `BCryptPasswordEncoder`.
  - [JwtService.java](../backend/src/main/java/com/inventory/service/JwtService.java) (JJWT 0.12.6, 256-bit HMAC validation) and [CustomUserDetailsService.java](../backend/src/main/java/com/inventory/service/CustomUserDetailsService.java).
  - [AdminInitializer.java](../backend/src/main/java/com/inventory/config/AdminInitializer.java) seeding the initial admin on empty `users` table in `dev`/`prod`.
- **Endpoints:**
  - [AuthController.java](../backend/src/main/java/com/inventory/controller/AuthController.java): `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password`.
  - [UserController.java](../backend/src/main/java/com/inventory/controller/UserController.java) (`@PreAuthorize("hasRole('ADMIN')")`): CRUD, status enable/disable, and password reset.

---

## Phase 3: Catalog Management (Categories, Suppliers, Products)
- **Goal:** Build full product catalog CRUD with server-side filtering, pagination, sorting, and relational integrity guards.
- **Schema:** Flyway `V3__catalog.sql` adding `suppliers` and `products` (`sku` unique, `category_id`, nullable `supplier_id`, `unit_price`, `cost_price`, `quantity`, `reorder_level`, `active`, `version` for `@Version` optimistic locking, plus indexes on `name`, `category_id`, `supplier_id`).
- **Business Rules:**
  - `GET`: `ADMIN` and `EMPLOYEE`; `POST`/`PUT`/`DELETE`: `ADMIN` only.
  - Soft deletes (`active=false`) blocked with `409 Conflict` if a Category or Supplier still has active products.
  - SKU regex validation, unique product name per category, `PUT /api/products/{id}` never mutates `quantity`, and `@EntityGraph` / fetch joins prevent N+1 queries.
- **Endpoints:** `/api/categories`, `/api/suppliers`, and `/api/products` returning `PageResponse<T>` (`size` capped at 100, `lowStockOnly=true` filter on products).

---

## Phase 4: Inventory Tracking & Low-Stock Notifications
- **Goal:** Centralize all stock changes inside a single transactional service with immutable audit history and low-stock alerting.
- **Schema:** Flyway `V4__inventory.sql` adding `low_stock_alerted` on `products`, `stock_movements` (`type` IN/OUT/ADJUSTMENT, `quantity`, `quantity_before`, `quantity_after`, `reason`, `reference_type`, `reference_id`, `created_by`, index `(product_id, created_at)`), and `notifications` (virtual generated `unread_product_id` unique constraint preventing duplicate unread `LOW_STOCK` alerts per product).
- **Service Authority ([InventoryService.java](../backend/src/main/java/com/inventory/service/InventoryService.java)):**
  - `receiveStock`, `adjustStock` (`ADMIN` only, required reason, target quantity or delta), `removeStock` (`409 InsufficientStockException` if stock goes negative).
  - Optimistic `@Version` conflict handling mapped cleanly to `409 Conflict` via `GlobalExceptionHandler`.
  - Low-stock alert trigger when decreasing to `<= reorder_level` (re-armed upon restock above threshold) plus configurable [LowStockAlertScheduler.java](../backend/src/main/java/com/inventory/service/LowStockAlertScheduler.java) disabled in tests.
- **Endpoints:** [InventoryController.java](../backend/src/main/java/com/inventory/controller/InventoryController.java) (`/api/inventory/receive`, `/adjust`, overview, `/{productId}/movements`) and [NotificationController.java](../backend/src/main/java/com/inventory/controller/NotificationController.java) (list, `/unread-count`, `/{id}/read`, `/read-all`).

---

## Phase 5 & 5B: Customers, Customer Orders & Supplier Purchase Orders
- **Phase 5 (Orders & Customers):**
  - Flyway `V5__orders.sql` adding `customers`, `orders` (`order_number`, optional `customer_id`, `status` PENDING/COMPLETED/CANCELLED, `subtotal`, `discount`, `tax`, `total`, `created_by`), and `order_items` (`product_name_snapshot`, `sku_snapshot`, `unit_price`, `quantity`, `line_total`).
  - Customer CRUD (create/edit for `ADMIN` & `EMPLOYEE`; soft delete `ADMIN` only).
  - Atomic `@Transactional` `POST /api/orders`: locks product rows in **ascending `productId` order** (`FOR UPDATE`) to prevent deadlocks, validates stock, computes totals server-side (`tax-rate: 0.10`), creates `PENDING` order + item snapshots, calls `InventoryService.removeStock`, and rolls back completely on insufficient stock (`409`).
  - `PATCH /api/orders/{id}/complete` and `PATCH /api/orders/{id}/cancel` (restores stock via `receiveStock` with reason `"Order cancelled"`). Employees see only orders they created; admins see all.
- **Phase 5B (Purchase Orders):**
  - Flyway `V6__purchase_orders.sql` adding `purchase_orders` (`DRAFT`/`ORDERED`/`RECEIVED`/`CANCELLED`) and `purchase_order_items` (`quantity_ordered`, `quantity_received`, `unit_cost`).
  - `ADMIN` creates/orders/cancels; `ADMIN` and `EMPLOYEE` receive (partial or full), rejecting over-receiving and calling `InventoryService.receiveStock` (`referenceType="PO"`), auto-transitioning PO to `RECEIVED` when all lines complete.
  - `GET /api/suppliers/{id}/reorder-suggestions` returning a supplier's low-stock products.

---

## Phase 6: Reporting, Profit Snapshots & Dashboard APIs
- **Schema:** Flyway `V7__reporting_and_cost_snapshot.sql` adding `cost_price_snapshot` on `order_items` (populated by `OrderService`) and composite indexes on `orders(status, created_at)`, `order_items(order_id, product_id)`, and `products(active, quantity, reorder_level)`.
- **Aggregations & Exports ([ReportService.java](../backend/src/main/java/com/inventory/service/ReportService.java)):**
  - `GET /api/dashboard/summary` (cost/profit/valuation populated for `ADMIN` only; omitted for `EMPLOYEE`).
  - `GET /api/reports/sales` (`DAY`/`WEEK`/`MONTH` grouping, max 366-day range, `COMPLETED` orders only), `/top-products`, `/sales-by-category`, `/low-stock`, `/inventory-valuation`, plus CSV exports (`/export` and `?format=csv`).
- **Dev Seeder:** `@Profile("dev")` [DataSeeder.java](../backend/src/main/java/com/inventory/config/DataSeeder.java) seeding 5 categories, 6 suppliers, 40 products, 15 customers, and 150 historical orders via service boundaries.

---

## Phase 7A & 7B: React 18 Frontend (`/frontend`)
- **Phase 7A (Foundation):**
  - React 18 + TypeScript + Vite + Material UI + React Router + Axios + TanStack Query + React Hook Form + Zod + Vitest/RTL.
  - `AuthContext` (memory + `sessionStorage` with documented XSS tradeoff), Bearer + `401` Axios interceptors, `ProtectedRoute` & `RoleRoute`, responsive `AppLayout` sidebar/topbar, shared `DataTable` / `ConfirmDialog` / `PageHeader` / `LoadingState` / `EmptyState` / `ErrorState`, and CRUD pages for `Users` (`ADMIN`), `Categories`, `Suppliers`, and `Products`.
- **Phase 7B (Remaining Screens & Polish):**
  - `InventoryPage` (status chips, `Receive Stock`, `ADMIN`-only `Adjust Stock`, Movement History drawer).
  - `NotificationsBell` (60s polling unread badge, popover list, mark read/all, click-through to product).
  - `NewOrderPage` (POS product picker, stock-clamped cart steppers, customer quick-add, estimated tax/total preview, cart preserved on `409` errors).
  - `OrdersPage` & `OrderDetailPage` (multi-filter table, complete/cancel confirmations, `@media print` invoice stylesheet).
  - `CustomersPage`, `DashboardPage` (KPI cards + Recharts `AreaChart`/`BarChart`/`PieChart`, hiding cost/profit/valuation/charts from `EMPLOYEE`), and `ReportsPage` (tabbed reports + authenticated Blob CSV exports).
  - Skeleton loaders, automatic `document.title` updates, and tablet-responsive grids.

---

## Phase 8 & Cloud Deployment (Production Polish, Railway + Vercel)
- **Testing & Coverage:** Shared singleton Testcontainers `mysql:8.0` ([AbstractMySqlIntegrationTest.java](../backend/src/test/java/com/inventory/AbstractMySqlIntegrationTest.java)) across all integration, concurrency, and repository tests; JaCoCo `>= 70%` service-layer `LINE` coverage gate.
- **Security Hardening:**
  - Externalized `CorsProperties` (`CORS_ALLOWED_ORIGINS`, wildcard `*` disallowed with credentials).
  - `LoginRateLimiter` (5 failed logins / 15 min -> `HTTP 429` + `Retry-After`).
  - Explicit HTTP security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), `SWAGGER_ENABLED=false` in `prod`, `JwtService` rejecting dev placeholder secrets in `prod`, [ProdSecretValidator.java](../backend/src/main/java/com/inventory/config/ProdSecretValidator.java) failing fast if prod env vars are missing/blank, `QueryUtils.sanitizePageable` sort allowlists across all paginated services, and `@JsonIgnore` + `@ToString(exclude = "passwordHash")` on `User`.
- **Observability:** [RequestIdFilter.java](../backend/src/main/java/com/inventory/config/RequestIdFilter.java) (`X-Request-Id` + SLF4J MDC), ECS structured logging in `prod`, Actuator restricted to `health,info` (`show-details: when-authorized`), and operational service logs.
- **Containers, CI & Documentation:**
  - Multi-stage [backend/Dockerfile](../backend/Dockerfile) (`maven:3.9-eclipse-temurin-21-alpine` → `eclipse-temurin:21-jre-alpine`, dynamic `${PORT:-8080}` healthcheck, `-XX:MaxRAMPercentage=75.0`), [frontend/Dockerfile](../frontend/Dockerfile) + [nginx.conf](../frontend/nginx.conf), root [docker-compose.yml](../docker-compose.yml).
  - GitHub Actions [.github/workflows/ci.yml](../.github/workflows/ci.yml), Postman collection/env under `postman/`, [deployment.md](deployment.md), [frontend/vercel.json](../frontend/vercel.json), and [README.md](../README.md) with architecture/ER Mermaid diagrams, CI badge, screenshots, and live demo URLs.
- **Cloud Target:** Railway (MySQL + Docker backend over private network) + Vercel (`/frontend` Vite SPA with `VITE_API_BASE_URL` pointing to Railway and `CORS_ALLOWED_ORIGINS` updated to the Vercel domain).
