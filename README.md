# ReportFlow 📊

> Custom reporting engine for subscription businesses — built with React, Node.js, PostgreSQL, Redis, and Docker.

---

## Project Structure

```
reportflow/
├── backend/                    # Node.js / Express API
│   ├── src/
│   │   ├── index.js            # Server entry point
│   │   ├── db/
│   │   │   ├── client.js       # PostgreSQL pool
│   │   │   ├── redis.js        # Redis client + cache helpers
│   │   │   └── init.sql        # Schema + seed data (auto-runs on first boot)
│   │   ├── routes/
│   │   │   ├── auth.js         # Login / register / refresh
│   │   │   ├── reports.js      # CRUD + run + export
│   │   │   ├── integrations.js # Connect Stripe / Chargebee / Recurly
│   │   │   ├── schedules.js    # Scheduled delivery
│   │   │   └── webhooks.js     # Real-time webhook receiver
│   │   ├── middleware/
│   │   │   ├── auth.js         # JWT authentication
│   │   │   └── errorHandler.js
│   │   ├── services/
│   │   │   ├── reportEngine.js # Query builder (config JSON → SQL)
│   │   │   └── websocket.js    # WS server + org-scoped broadcast
│   │   ├── workers/
│   │   │   ├── queues.js       # BullMQ queue definitions
│   │   │   └── index.js        # Sync + export worker processes
│   │   └── utils/
│   │       └── logger.js       # Winston logger
│   ├── Dockerfile
│   └── package.json
│
├── frontend/                   # React + Vite
│   ├── src/
│   │   ├── main.jsx            # Entry point
│   │   ├── App.jsx             # Router
│   │   ├── index.css           # Tailwind + custom tokens
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   ├── DashboardPage.jsx
│   │   │   ├── ReportsPage.jsx
│   │   │   ├── ReportBuilderPage.jsx
│   │   │   └── IntegrationsPage.jsx
│   │   ├── components/layout/
│   │   │   └── Layout.jsx      # Sidebar navigation shell
│   │   ├── store/
│   │   │   └── authStore.js    # Zustand auth state
│   │   ├── services/
│   │   │   └── api.js          # Axios + JWT interceptors
│   │   └── hooks/
│   │       └── useWebSocket.js # WS hook with auto-reconnect
│   ├── Dockerfile
│   ├── vite.config.js
│   └── package.json
│
├── docker-compose.yml          # Orchestrates all services
├── .env.example                # Copy to .env and fill in secrets
└── README.md
```

---

## Quick Start

### 1. Prerequisites
- Docker Desktop (or Docker Engine + Docker Compose)
- Git

### 2. Clone and configure
```bash
git clone <your-repo>
cd reportflow
cp .env.example .env
# Edit .env and set your secrets (JWT keys, billing API keys, etc.)
```

### 3. Start everything
```bash
docker compose up --build
```

This will start:
| Service | URL | Description |
|---------|-----|-------------|
| **Frontend** | http://localhost:3000 | React app |
| **Backend API** | http://localhost:4000 | Express REST API |
| **PostgreSQL** | localhost:5432 | Database |
| **Redis** | localhost:6379 | Cache + job queue |
| **Worker** | (background) | BullMQ sync + export jobs |

### 4. Log in
- URL: http://localhost:3000/login
- Email: `demo@reportflow.io`
- Password: `demo1234`

---

## Development Workflow

```bash
# Start all services (with hot reload)
docker compose up

# Rebuild after dependency changes
docker compose up --build

# View logs from a specific service
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f worker

# Stop everything
docker compose down

# Stop + remove volumes (clean slate)
docker compose down -v

# Run a one-off command in backend container
docker compose exec backend node src/db/seed.js
```

---

## API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/register` | Register new org + admin user |
| POST | `/api/v1/auth/login` | Login, returns JWT pair |
| POST | `/api/v1/auth/refresh` | Rotate access token |
| GET | `/api/v1/auth/me` | Get current user |

### Reports
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/reports` | List all reports |
| POST | `/api/v1/reports` | Create report |
| GET | `/api/v1/reports/:id` | Get report |
| PUT | `/api/v1/reports/:id` | Update report |
| DELETE | `/api/v1/reports/:id` | Soft-delete |
| POST | `/api/v1/reports/:id/run` | Execute query (cached) |
| POST | `/api/v1/reports/:id/export` | Queue PDF/CSV export |

### Integrations
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/integrations` | List connected sources |
| POST | `/api/v1/integrations/connect` | Add integration |
| POST | `/api/v1/integrations/:id/sync` | Trigger manual sync |
| DELETE | `/api/v1/integrations/:id` | Remove integration |

---

## Report Config Schema

```json
{
  "metrics": ["mrr", "churn_rate"],
  "dateRange": { "type": "rolling", "window": "90d" },
  "groupBy": "month",
  "chartType": "line"
}
```

**Available metrics:** `mrr` · `active_subscriptions` · `churn_rate` · `new_mrr` · `revenue` · `invoice_count`

**Date windows:** `7d` · `30d` · `90d` · `12m` · `24m`

---

## WebSocket Events

Connect: `ws://localhost:4000?token=<accessToken>`

| Event | Direction | Payload |
|-------|-----------|---------|
| `sync:started` | Server → Client | `{ sourceId, platform }` |
| `sync:complete` | Server → Client | `{ sourceId, summary }` |
| `sync:error` | Server → Client | `{ sourceId, error }` |
| `export:ready` | Server → Client | `{ exportId, downloadUrl }` |
| `cache:invalidated` | Server → Client | `{ orgId }` |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + Tailwind CSS |
| Charts | Recharts |
| State | Zustand |
| Backend | Node.js + Express |
| Auth | JWT (access 15m + refresh 7d) |
| Database | PostgreSQL 15 |
| Cache | Redis 7 |
| Job Queue | BullMQ |
| Real-time | WebSocket (ws) |
| Infrastructure | Docker Compose |

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `POSTGRES_USER` | Yes | DB username |
| `POSTGRES_PASSWORD` | Yes | DB password |
| `JWT_SECRET` | Yes | Access token signing key |
| `JWT_REFRESH_SECRET` | Yes | Refresh token signing key |
| `STRIPE_CLIENT_SECRET` | Optional | Stripe integration |
| `CHARGEBEE_API_KEY` | Optional | Chargebee integration |
| `RECURLY_API_KEY` | Optional | Recurly integration |
| `SENDGRID_API_KEY` | Optional | Email delivery for scheduled reports |

---

## Roadmap

- [ ] Stripe/Chargebee/Recurly live API sync implementation
- [ ] PDF export via Puppeteer
- [ ] S3 file upload for exports
- [ ] Scheduled report delivery (email + Slack)
- [ ] Multi-user invite system
- [ ] Stripe Billing integration for SaaS plans
- [ ] Drag-and-drop reordering of report metrics (dnd-kit)
# reportflow
