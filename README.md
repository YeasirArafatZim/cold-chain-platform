# Cold-Chain Allocation Platform

Operations console and API for assigning temperature-controlled cargo to fleet capacity, handling disruptions, and executing deterministic rescue plans. The stack is **NestJS**, **Next.js**, **Prisma**, **PostgreSQL**, and **Socket.IO**. There is no separate Redis layer—idempotency and locking use Postgres.

## Features

- **Atomic multi-truck booking** with ordered row locks, zone matching (chilled vs frozen), and full rollback if any leg fails
- **Idempotent bookings** via `Idempotency-Key` header (Postgres-backed)
- **Disruption injection** and **rescue planning** with per-candidate validation explanations and ranked alternatives
- **Real-time updates** over Socket.IO (`fleet.updated`, `booking.updated`, `disruption.updated`, `rescue.updated`)
- **Operations UI**: overview, fleet, bookings, hubs, disruptions, rescue, audit logs, and simulation (parallel booking stress test)

## Repository layout

| Path | Description |
|------|-------------|
| `backend/` | NestJS API, Prisma schema, migrations, seed |
| `frontend/` | Next.js App Router dashboard |
| `docker-compose.yml` | Postgres + API + web app |

## Quick start (Docker)

**Requirements:** Docker and Docker Compose.

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Operations console | http://localhost:3000 |
| API (global prefix `/api`) | http://localhost:5000/api |
| Health | http://localhost:5000/api/health |
| Postgres | `localhost:5432` (user/password/db: `postgres` / `postgres` / `coldchain`) |

On backend startup, the container runs `prisma migrate deploy` and seeds demo hubs, trucks, and sample shipments.

### Frontend API URL in Docker

The frontend bakes `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` at **build** time. Defaults in `frontend/Dockerfile` are `http://localhost:5000`. Override via compose build args when the browser must reach the API on another host (for example a tunnel):

```yaml
frontend:
  build:
    args:
      NEXT_PUBLIC_API_URL: https://your-api-host.example
      NEXT_PUBLIC_WS_URL: https://your-api-host.example
```

Then rebuild: `docker compose up --build`.

## Local development (without Docker)

### Database

Run Postgres 17 (or compatible) and set:

```bash
# backend/.env (create if needed)
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/coldchain?schema=public"
PORT=5000
```

Create the database, then from `backend/`:

```bash
npm ci
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```

### Frontend

```bash
cd frontend
npm ci
# optional: .env.local
# NEXT_PUBLIC_API_URL=http://localhost:5000
# NEXT_PUBLIC_WS_URL=http://localhost:5000
npm run dev
```

Open http://localhost:3000 (dev server default).

## API overview

All routes are under `/api`. Booking and disruption writes expect an **`Idempotency-Key`** header.

| Area | Methods | Notes |
|------|---------|--------|
| Fleet | `GET /overview`, `/hubs`, `/hubs/capacity`, `/trucks`, `/trucks/:id` | |
| Booking | `POST /bookings` | Requires `originHubCode`, `destinationHubCode`; returns confirmation and truck allocations |
| Shipments | `GET /shipments`, `POST /shipments/:id/release` | |
| Disruptions | `POST /disruptions`, `GET /disruptions`, `GET /disruptions/:id` | Five disruption kinds |
| Rescue | `POST /rescue-plans/:id/approve`, `POST /rescue-plans/:id/reject` | Body: `actorId`, `version`; optional `overrideRole`: `dispatcher` \| `manager` |
| Audit | `GET /audit?limit=100` | Read-only event log |
| Health | `GET /health` | |

## Domain rules (summary)

- Trucks bookable for new cargo only in **`AVAILABLE`** or **`IN_TRANSIT`**; temperature zone must match shipment zone exactly.
- Multi-truck bookings are **all-or-nothing** inside one transaction.
- Rescue candidates are validated individually; rejections include reasons (zone, capacity, ETA, corridor). Overrides cannot approve a temperature-incompatible truck.

## Tests

From `backend/`:

```bash
npm test
```

Integration tests (concurrent booking) run when `RUN_INTEGRATION=1` and a migrated database is available.

## Troubleshooting

- **Stale UI after schema changes:** recreate the stack or run migrations against your volume: `docker compose down` (add `-v` only if you accept wiping data), then `docker compose up --build`.
- **Frontend cannot reach API in Docker:** check build-time `NEXT_PUBLIC_*` URLs match where the browser loads the API.
- **Orphan `coldchain-redis` container:** Redis was removed from the stack; safe to delete with `docker compose up --remove-orphans`.

## License

Private / unlicensed unless otherwise specified in package metadata.