SalePoint — Offline‑First POS (Desktop + Backend)
================================================

An offline‑first Point of Sale built with Electron + React on the desktop and Spring Boot + MySQL on the backend. It syncs reliably over flaky networks using an outbox/pull replication protocol and bootstraps new devices automatically.

<p align="center">
  <img src="snapshots/cashier_login.png" alt="Cashier Login" width="31%" style="margin:4px;"/>
  <img src="snapshots/products.png" alt="Products" width="31%" style="margin:4px;"/>
  <img src="snapshots/payment_method.png" alt="Checkout" width="31%" style="margin:4px;"/>
</p>

[![Electron](https://img.shields.io/badge/Electron-31.x-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=061C2D)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Ant%20Design](https://img.shields.io/badge/Ant%20Design-5-0170FE?logo=antdesign&logoColor=white)](https://ant.design/)
[![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Spring%20Boot](https://img.shields.io/badge/Spring%20Boot-3.3-6DB33F?logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Java](https://img.shields.io/badge/Java-21-007396?logo=openjdk&logoColor=white)](https://openjdk.org/)
[![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Flyway](https://img.shields.io/badge/Flyway-migrations-CC0200?logo=flyway&logoColor=white)](https://flywaydb.org/)

Overview
--------

SalePoint demonstrates a production‑style POS with:
- Offline‑first UX backed by local SQLite and background sync.
- Fast product search, cart/checkout with discounts, and cashier PIN login.
- Simple setup: run MySQL with Docker, boot the Spring Boot API, and start the Electron app.
- Clear, auditable sync protocol using change envelopes, server checkpoints, and bootstrap endpoints.

Key Features
------------
- Offline‑first data model with WAL‑tuned SQLite and write‑ahead outbox.
- Robust sync loop (push/outbox then pull/checkpoint) every 10 seconds, plus “Sync Now”.
- Auto‑bootstrap: first‑run pulls products and cashiers from the server.
- Cashier login via PIN keypad; persistent session.
- Product catalog: create/edit/delete, SKU search, categories, and demo seeding.
- Sell flow: cart, quantity controls, taxes, discounts, cash/card payment and receipt.
- Sync status page: last push/pull, server checkpoint, and outbox queue size.

Architecture
------------

<p align="center">
  <img src="snapshots/architecture.png" alt="SalePoint Architecture" width="85%" />
</p>

Sync Protocol
-------------

- Endpoints: `/api/sync/push`, `/api/sync/pull`, `/api/sync/bootstrap/products`, `/api/sync/bootstrap/cashiers`.
- Change envelope fields: `changeId`, `entityType`, `entityId`, `op` (I/U/D), `version`, `payload`, `changedAt`.
- Push: desktop batches up to 500 outbox changes and posts them. Server upserts by entity type, records in `server_change_log`, returns `accepted[]`, `rejected[]`, and a `serverCheckpoint`.
- Pull: desktop posts `since=<serverCheckpoint>` and receives ordered changes plus a new `serverCheckpoint` to atomically apply and advance.
- Conflict handling: server applies only when `incoming.version >= existing.version` per entity; deletes are tombstoned via `op='D'`.
- Bootstrap: new devices call bootstrap endpoints to hydrate core tables before normal sync begins.

Screenshots
-----------

<p align="center">
  <img src="snapshots/cashier_tabs.png" alt="Cashier tabs" width="31%" style="margin:4px;"/>
  <img src="snapshots/orders_stats.png" alt="Orders stats" width="31%" style="margin:4px;"/>
  <img src="snapshots/sync_status.png" alt="Sync status" width="31%" style="margin:4px;"/>
</p>

Tech Stack
----------

| Component | Technology | Notes |
| --- | --- | --- |
| Desktop | Electron, React 18, TypeScript 5, Ant Design 5 | Built with `electron-vite`; IPC bridges UI to local DB and sync.
| Local DB | SQLite (`better-sqlite3`) | WAL mode; triggers maintain `change_log` and `outbox`.
| Backend | Spring Boot 3.3 (Java 21) | Sync controller/service, DTOs, JSON mapping.
| Database | MySQL 8 | Flyway migrations; `server_change_log` drives pull replication.

Quick Start
-----------

1) Database (Docker, optional but easiest)
- From project root: `docker compose up -d`
- MySQL runs at `localhost:3306` with DB `salepoint` and user/password `salepoint`.

2) Backend API
- Requirements: Java 21, Maven.
- Config: `salepoint-server/src/main/resources/application.yml` points to the MySQL instance.
- Run: in `salepoint-server`: `mvn spring-boot:run`
- API base: `http://localhost:8080/api/sync`

3) Desktop app
- Requirements: Node.js LTS (recommend 20.x) with native modules support.
- Install: in `salepoint-desktop`: `npm install`
- Dev: `npm run dev`
- Sync URL: defaults to `http://localhost:8080/api/sync`. Configure in Settings, or set `SYNC_BASE` before launch.

First‑Run & Multi‑Device
------------------------

- New device: on first run, the app bootstraps products and cashiers from the server, then starts the normal push/pull loop (every 10s). You can also trigger Sync Now from the Sync Status page.
- Multiple desktops: point each desktop to the same server. Changes propagate via the server change log using checkpoints.

Project Structure
-----------------

```
salepoint-desktop/      # Electron + React app (IPC, UI, sync scheduler)
  src/main/lib/db.ts    # SQLite schema, triggers, device ID, app settings
  src/main/lib/sync.ts  # Push/pull + bootstrap logic
  src/main/lib/ipc.ts   # IPC endpoints used by the renderer
  src/renderer/         # React UI (Products, Sell, SyncStatus, Settings, etc.)

salepoint-server/       # Spring Boot backend
  src/main/java/com/salepoint/sync/SyncController.java
  src/main/java/com/salepoint/sync/SyncService.java
  src/main/resources/db/migration/  # Flyway migrations (MySQL)

snapshots/              # UI screenshots used in this README
```

Configuration
-------------

- Desktop
  - `SYNC_BASE` env var or use Settings page to set the sync URL.
- Server (MySQL)
  - Edit `salepoint-server/src/main/resources/application.yml` to match your DB.
  - Flyway runs migrations `V1__init.sql`


What’s Next
-----------

- Add role‑based permissions, audit trails, and richer reporting.
- Conflict resolution beyond version checks (e.g., field‑level merges).
- Packaging installers for Windows/macOS and CI pipelines.

