# Master Walkthrough (Phase 1 – Phase 8 & Cloud Deployment)

End-to-end record of everything built, tested, containerized, released (`v1.0.0`), and deployed across Phases 1 through 8 for **StockLedger — Inventory & Order Management System**.

---

## Git & Release Timeline (`main`)
| Milestone | Commit(s) / PR | Highlights |
| --- | --- | --- |
| **Phase 1 & 2** | `ca3007d` | Maven Spring Boot 3.4 setup, `V1` (`categories`), `V2` (`roles`, `users`), JWT auth, RBAC (`ADMIN`/`EMPLOYEE`), OpenAPI, `docker-compose.yml` MySQL 8 |
| **Phase 3 (Catalog)** | `543f0ad`, `15fbcb8` | `V3__catalog.sql` (`suppliers`, `products`), paginated/sorted CRUD, SKU & per-category name checks, soft-delete `409` guards, N+1 fetch-join fixes |
| **Phase 4 (Inventory)** | `6453b21`, `7ffd56d` | `V4__inventory.sql` (`stock_movements`, `notifications`), `InventoryService` single stock authority, `@Version` optimistic lock handling, low-stock alerts + 20-thread concurrency test |
| **Phase 5 (Orders & Customers)** | `8a166fb`, `c579e05` | `V5__orders.sql` (`customers`, `orders`, `order_items`), customer CRUD, deadlock-free ascending-ID `FOR UPDATE` checkout, complete/cancel stock restore + concurrency race test |
| **Phase 5B (Purchase Orders)** | `91adccb`, `2f2679a` | `V6__purchase_orders.sql` (`purchase_orders`, `purchase_order_items`), partial/full receiving, over-receive rejection, `/suppliers/{id}/reorder-suggestions` |
| **Phase 6 (Reports & Seeder)** | `17963bf`, `f850ef5` | `V7__reporting_and_cost_snapshot.sql` (`cost_price_snapshot` + 3 composite report indexes), Dashboard & Report endpoints + CSV exports, `DataSeeder` (`dev`) |
| **Phase 7A & 7B (Frontend)** | `0d7c1da` | React 18 + TypeScript + MUI UI in `/frontend` (Auth, Users, Catalog CRUD, Inventory & Movement drawer, 60s Notifications bell, POS New Order, Orders & Print Invoice, Customers, Recharts Dashboard, Reports CSV exports, 15 Vitest tests) |
| **Phase 8 (Production Polish)** | `f8cdc2a`, `4599356`, `d889181`, `a513543` (`PR #1`) | Testcontainers MySQL 8, JaCoCo (`86.79%` service coverage), CORS/Rate-Limit/Headers/Sort allowlists, `X-Request-Id` MDC logging, Dockerfiles + Compose, GitHub Actions CI, Postman collection, README badge/diagrams, `v1.0.0` release |
| **Deployment Prep** | `8d7ac7f`, `3a051ce` (`PR #2`) | `PORT` binding, [ProdSecretValidator.java](../backend/src/main/java/com/inventory/config/ProdSecretValidator.java), [ProdDeploymentConfigTest.java](../backend/src/test/java/com/inventory/config/ProdDeploymentConfigTest.java), [deployment.md](deployment.md), Live Demo README section |
| **Cloud Fix & Live URLs** | `529eed2`, `15eafb8` (`PR #3`) | Preinstalled `maven:3.9-eclipse-temurin-21-alpine` in [backend/Dockerfile](../backend/Dockerfile) fixing Railway `mvnw` `429`, updated live URLs in [README.md](../README.md) |

---

## Implemented Deliverables

### Backend (`/backend`)
- **Migrations (`src/main/resources/db/migration/`):** Immutable `V1__baseline.sql` through `V7__reporting_and_cost_snapshot.sql` owned by Flyway with `spring.jpa.hibernate.ddl-auto=validate`.
- **Domain Entities (`entity/`):** `BaseEntity`, `Role`, `User`, `Category`, `Supplier`, `Product`, `StockMovement`, `Notification`, `Customer`, `Order`, `OrderItem`, `PurchaseOrder`, `PurchaseOrderItem` + enums (`RoleName`, `StockStatus`, `MovementType`, `NotificationType`, `OrderStatus`, `PurchaseOrderStatus`).
- **Controllers (`controller/`):** `AuthController`, `UserController`, `CategoryController`, `SupplierController`, `ProductController`, `InventoryController`, `NotificationController`, `CustomerController`, `OrderController`, `PurchaseOrderController`, `DashboardController`, `ReportController`, and `HealthController`.
- **Services & Security/Observability (`service/`, `config/`, `util/`, `exception/`):**
  - Strictly layered `Controller -> Service -> Repository` with DTO/record boundaries only.
  - `LoginRateLimiter` (`5` failures / `15m` -> `HTTP 429`), `RequestIdFilter` (`X-Request-Id` + MDC), `CorsProperties` / `CorsConfig`, `ProdSecretValidator`, `QueryUtils.sanitizePageable` sort allowlists, and `GlobalExceptionHandler` returning unified `ErrorResponse` JSON.
- **Test Suites (`src/test/java/`):**
  - Singleton Testcontainers MySQL 8 base ([AbstractMySqlIntegrationTest.java](../backend/src/test/java/com/inventory/AbstractMySqlIntegrationTest.java)) shared across `AuthAndUserIntegrationTest`, `CatalogIntegrationTest`, `InventoryIntegrationTest`, `OrderIntegrationTest`, `PurchaseOrderIntegrationTest`, `ReportIntegrationTest`, `SecurityAndObservabilityIntegrationTest`, `InventoryConcurrencyTest`, `OrderConcurrencyTest`, `InventoryManagementApplicationTests`, and `ProductRepositoryTest`.
  - Unit & slice tests: `HealthControllerTest`, `CategoryServiceTest`, `InventoryServiceTest`, `JwtServiceTest`, `OrderServiceTest`, `ProductServiceTest`, `PurchaseOrderServiceTest`, `ReportServiceTest`, `SupplierServiceTest`, `UserServiceTest`, `QueryUtilsTest`, and `ProdDeploymentConfigTest`.

### Frontend (`/frontend`)
- **Core Infrastructure:** [axiosClient.ts](../frontend/src/api/axiosClient.ts), `AuthContext` & `ToastContext`, `ProtectedRoute` & `RoleRoute`, responsive [AppLayout.tsx](../frontend/src/layouts/AppLayout.tsx), and [NotificationsBell.tsx](../frontend/src/components/NotificationsBell.tsx).
- **Pages (`src/pages/`):** `LoginPage`, `DashboardPage` (Recharts analytics hidden from employees), `NewOrderPage`, `OrdersPage`, `OrderDetailPage` (`@media print` invoice view), `InventoryPage` (Receive/Adjust/Movement History drawer), `ProductsPage`, `CategoriesPage`, `SuppliersPage`, `CustomersPage`, `ReportsPage` (tabbed reports + Blob CSV downloads), and `UsersPage`.
- **Vitest + RTL Tests (`src/__tests__/`):** `LoginPage.test.tsx`, `ProtectedRoute.test.tsx`, `CategoriesPage.test.tsx`, `InventoryPage.test.tsx`, `NewOrderPage.test.tsx`, and `DashboardPage.test.tsx`.

### DevOps, Tooling & Documentation
- Multi-stage Dockerfiles ([backend/Dockerfile](../backend/Dockerfile), [frontend/Dockerfile](../frontend/Dockerfile) + [nginx.conf](../frontend/nginx.conf)), root [docker-compose.yml](../docker-compose.yml), and [frontend/vercel.json](../frontend/vercel.json).
- CI workflow [.github/workflows/ci.yml](../.github/workflows/ci.yml), Postman collection/env under `postman/`, [deployment.md](deployment.md), and [README.md](../README.md).

---

## Verification Evidence

### Automated Builds & Coverage
- **Backend Full Suite (Phase 8 `.\mvnw.cmd clean verify -B` + CI PRs `#1`, `#2`, `#3`):**
  - All `54` tests passed against Testcontainers `mysql:8.0`.
  - JaCoCo line coverage on `com.inventory.service`: **86.79%** (`729 / 840` lines), exceeding the `70%` gate.
  - Later deployment-prep unit suite (`ProdDeploymentConfigTest` + unit tests): **35 / 35** passed + clean JAR build, followed by green GitHub Actions CI on PRs `#2` and `#3`.
- **Frontend Suite (`npm run lint`, `npm test -- --run`, `npm run build`):**
  - ESLint (`--max-warnings 0`): `0` errors, `0` warnings.
  - Vitest: **6 test files, 15 tests passed**.
  - Production `tsc -b && vite build`: clean bundle.

### Local Docker Compose & Browser Verification
- Built and booted all 3 containers (`mysql`, `backend`, `frontend`) cleanly via `docker compose up --build -d --wait`.
- Verified end-to-end Admin flow (Dashboard charts, Inventory adjust/movements, POS order `ORD-20261212-0171` triggering low-stock alert, notification bell click-through, order cancellation restoring stock, `sales-report.csv` export, and `768x1024` tablet layout) and Employee RBAC flow (`Users` hidden, `/users` blocked with `"Access restricted"`, cost/profit/valuation/charts hidden).

### Live Cloud Deployment (Railway + Vercel)
- **GitHub Release:** Annotated tag `v1.0.0` pushed and published on GitHub (`CI passing` badge active, topics added, repository pinned).
- **Vercel Frontend:** `https://inventory-order-management-system-ashen-two.vercel.app` (`/` and `/orders` reload return `HTTP 200`, zero console errors).
- **Railway Backend:** `https://inventory-order-management-production-47578042.up.railway.app` (Deployment `911f89a9` active from `15eafb8`, `Flyway` applied 7 migrations, `GET /api/health` and `GET /actuator/health` return `HTTP 200` `UP`, `SWAGGER_ENABLED=false` blocks Swagger).
- **Cross-Origin CORS Check:** `OPTIONS` (`200`) and `POST /api/auth/login` (`401 Invalid email or password`) from the Vercel origin succeeded with `Access-Control-Allow-Origin: https://inventory-order-management-system-ashen-two.vercel.app`.

---

## Screenshots Gallery

### Dashboard KPIs & Sales Over Time (Containerized)
![Dashboard KPIs & Sales Over Time (Containerized)](screenshots/dashboard.png)

### POS New Order
![POS New Order](screenshots/new-order-pos.png)

### Order Detail & Printable Invoice
![Order Detail & Printable Invoice](screenshots/order-detail.png)

### Inventory Movement History Drawer
![Inventory Movement History Drawer](screenshots/inventory-drawer.png)

### Low-Stock Notifications Popover
![Low-Stock Notifications Popover](screenshots/notifications-bell.png)

### Reports & CSV Export
![Reports & CSV Export](screenshots/reports-sales.png)

### Employee Dashboard (Cost/Profit Hidden)
![Employee Dashboard (Cost/Profit Hidden)](screenshots/employee-dashboard.png)

### Employee Blocked on `/users`
![Employee Blocked on /users](screenshots/employee-users-blocked.png)
