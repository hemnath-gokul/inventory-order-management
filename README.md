# Inventory & Order Management System

A full-stack portfolio project built phase by phase with Spring Boot 3, MySQL 8, Flyway, and React.

## Tech Stack (Phase 1)

- **Java 21** & **Spring Boot 3.4**
- **Maven** (with Maven Wrapper)
- **MySQL 8** & **Spring Data JPA (Hibernate)**
- **Flyway** for schema migrations
- **Lombok** & **Bean Validation**
- **springdoc-openapi** (Swagger UI)

## Prerequisites

- Java 21 JDK
- Docker & Docker Compose

## Getting Started

### 1. Configure Environment Variables (Optional for Local Dev)

Copy `.env.example` to `.env` if you want to customize local database credentials:

```bash
cp .env.example .env
```

The `dev` profile falls back to the default credentials in `.env.example`, so local startup works out of the box.

### 2. Start MySQL via Docker Compose

From the repository root:

```bash
docker compose up -d
```

Verify the MySQL container is healthy (exposed on host port `3307` by default via `DB_PORT` so it does not conflict with a local MySQL installation on `3306`):

```bash
docker compose ps
```

### 3. Build & Verify Backend

From the `backend` directory:

```bash
# macOS / Linux / Git Bash
./mvnw clean verify

# Windows PowerShell / CMD
.\mvnw.cmd clean verify
```

### 4. Run the Backend

From the `backend` directory:

```bash
# macOS / Linux / Git Bash
./mvnw spring-boot:run

# Windows PowerShell / CMD
.\mvnw.cmd spring-boot:run
```

On startup, Flyway applies `V1__baseline.sql` and Hibernate validates the schema against the JPA entities.

## Endpoints & API Docs

- **Health Check:** `GET http://localhost:8080/api/health`
- **Actuator Health:** `GET http://localhost:8080/actuator/health`
- **Swagger UI:** http://localhost:8080/swagger-ui/index.html
- **OpenAPI JSON:** http://localhost:8080/v3/api-docs
