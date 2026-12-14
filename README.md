# WorkSphere – Full-Stack Multi-Tenant Project Management & Workflow Automation Platform

**WorkSphere** is a modular, multi-tenant SaaS platform built across **all 15 assessments** of the WorkSphere engineering brief:

- **Frontend:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, React Hook Form + Zod, Lucide React
- **Core Backend:** Node.js, Express, TypeScript, JWT + Refresh-Token Rotation, RBAC, Optimistic Concurrency, Multer File Storage, Idempotent Workflow Engine, Signed Webhooks, OpenAPI/Swagger
- **Database:** PostgreSQL normalized multi-tenant schema + migrations + AI retrieval chunk metadata (`backend/src/db/migrations/`) with `pg-mem` embedded PostgreSQL fallback for zero-setup local dev/tests
- **Python Processing & Analytics Service:** Streaming O(1)-memory CSV processor, resumable AI knowledge pipeline (`python/worksphere_processor/`), and FastAPI analytics/grounded-QA/agentic-workflow service (`python/analytics_service/`)
- **DevOps & Docs:** Multi-stage Dockerfiles, Docker Compose, GitHub Actions CI/CD + AI evaluation gate, Nginx HTTPS config, backup/restore scripts, architecture/ER diagrams, and incident response drills

---

## Quick Start (Local Development Without Docker)

### 1. Frontend (`http://localhost:3000`)
```powershell
npm install
npm run dev
```

### 2. Node.js / Express Core API (`http://localhost:4000`)
```powershell
cd backend
npm install
npm run dev
```
- Swagger / OpenAPI UI: `http://localhost:4000/api/docs`
- Health / Readiness / Metrics: `http://localhost:4000/health`, `/ready`, `/metrics`
- Demo account password for seeded accounts (`admin@worksphere.demo`, `owner@acme.demo`, `pm@acme.demo`, `member@acme.demo`, `owner@nova.demo`): **`WorkSphere#2026`**

### 3. Python FastAPI Analytics & AI Service (`http://localhost:8000`)
```powershell
python -m venv python\.venv
python\.venv\Scripts\python.exe -m pip install -r python\requirements.txt
$env:PYTHONPATH="python"
python\.venv\Scripts\python.exe -m uvicorn analytics_service.main:app --port 8000
```

---

## Containerized Full Stack (Docker Compose)
```bash
cp .env.example .env
docker compose up --build -d
```
Runs PostgreSQL 16, Redis 7, Python FastAPI (`:8000`), Express Core API (`:4000`), and Next.js Frontend (`:3000`).

---

## Database Setup & Migrations
```powershell
cd backend
npm run migrate
```
- SQL migrations live in [`backend/src/db/migrations/`](backend/src/db/migrations/):
  - `001_init_core.sql` — Users, Organizations, Memberships, Refresh Tokens, Invitations, Teams, Projects, Milestones, Tasks (`version`), Subtasks, Comments, Attachments, Activity Events, Workflow Rules/Executions, Notifications, Audit Logs, Background Jobs, Webhook Events
  - `002_ai_and_retrieval.sql` — AI Request Metadata, Tenant/Role-Scoped `ai_document_chunks`, Human-Approved `ai_action_proposals`
  - `003_pgvector_optional.sql` — Optional `pgvector` index upgrade for PostgreSQL servers with `pgvector`

---

## Testing Commands

- **Frontend (`29` tests):** `npm test`
- **Backend (`12` tests):** `cd backend; npm test`
- **Backend AI Safety Gate:** `cd backend; npm run test:ai-eval`
- **Python (`5` tests):** `$env:PYTHONPATH="python"; python\.venv\Scripts\python.exe -m pytest python\tests -v`
- **Typechecks & Builds:**
  - Frontend: `npm run typecheck`, `npm run lint`, `npm run build`
  - Backend: `cd backend; npm run typecheck; npm run build`

---

## Documentation Index

- [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) — Living context, assessment completion status, verified test outputs, and pending external infrastructure notes
- [`backend/README.md`](backend/README.md) — Express backend setup, migrations, and scripts
- [`docs/ASSESSMENT_01.md`](docs/ASSESSMENT_01.md) — Frontend architecture & role boundaries
- [`docs/AI_ASSISTANT_ARCHITECTURE.md`](docs/AI_ASSISTANT_ARCHITECTURE.md) — AI gateway, streaming, prompt versioning, and tenant isolation
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Mermaid system architecture, ER diagram, and request data-flow diagrams
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Docker Compose, Nginx TLS, secrets, backups, and rollback guide
- [`docs/INCIDENT_RESPONSE.md`](docs/INCIDENT_RESPONSE.md) — Incident drills & root-cause controls
- [`docs/api/openapi.yaml`](docs/api/openapi.yaml) & [`docs/api/WorkSphere.postman_collection.json`](docs/api/WorkSphere.postman_collection.json) — OpenAPI 3.1 contract, Postman collection, and [`ai-tools.schema.json`](docs/api/ai-tools.schema.json)
- [`prompts/registry.json`](prompts/registry.json) — Versioned prompt templates with owners and rollback metadata
