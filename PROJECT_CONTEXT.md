# PROJECT_CONTEXT.md

## 1. Project Overview
**WorkSphere** is a Multi-Tenant Project Management & Workflow Automation SaaS platform spanning Next.js App Router frontend, Node.js/Express core REST API, PostgreSQL schema/migrations, Python streaming processor & FastAPI analytics/agentic service, Redis-compatible resilient job queue, Dockerfiles, CI/CD, OpenAPI/Postman docs, and incident response drills.

## 2. Current Assessment and Scope
- **Active Scope:** Assessments 01–15 implemented in repository (`src/`, `backend/`, `python/`, `deploy/`, `scripts/`, `docs/`, `.github/`).
- **Important Environment Distinction:**
  - Code, migrations, Dockerfiles, CI workflows, OpenAPI/Postman docs, and tests are implemented and verified locally (`46` passing automated tests across frontend/backend/Python + live 3-tier HTTP integration smoke test).
  - External infrastructure not installed on this local Windows host (`docker`, `psql`, live cloud hosting/TLS domain, external paid OpenAI API key) is configured cleanly via `.env.example`, `docker-compose.yml`, and `deploy/nginx/worksphere.conf`, while local dev/tests run cleanly using embedded `pg-mem` PostgreSQL SQL, local disk storage, and deterministic AI fallback.

## 3. Technology Stack
- **Frontend:** Next.js 15.5.29 (App Router), React 19, TypeScript, Tailwind CSS 3.4, TanStack Query, React Hook Form + Zod, Lucide React, Vitest + React Testing Library
- **Backend:** Node.js 22, Express 4.21, TypeScript, `pg` + `pg-mem`, `bcryptjs`, `jsonwebtoken`, `multer`, `helmet`, `cors`, `express-rate-limit`, `swagger-ui-express`, Supertest
- **Python & FastAPI:** Python 3.15.2, FastAPI 0.168, Pydantic 2.14, Uvicorn, HTTPX, Pytest 9.2

## 4. Completed Features (Assessments 01–15)
- **Assessment 01 (Frontend & AI UX):** 4 role-specific layouts (`/platform-admin`, `/organization`, `/project-manager`, `/member`), reusable UI/form primitives, loading/empty/error/unauthorized states, AI assistant drawer with streaming, cancellation, citations, feedback, correction, and disable toggle.
- **Assessment 02 (Express Core API):** Versioned `/api/v1/*` routes for Auth, Organizations, Invitations, Teams, Projects, Milestones, Tasks, Subtasks, Comments, Attachments, Activity, Workflows, Notifications, Analytics, Audit Logs, Webhooks, and AI Gateway.
- **Assessment 03 (PostgreSQL Data Model & AI Retrieval):** SQL migrations (`001_init_core.sql`, `002_ai_and_retrieval.sql`, `003_pgvector_optional.sql`), normalized tables, foreign keys, unique constraints, indexes, transactions, and tenant/role-scoped `ai_document_chunks` with `v1-bow64` embeddings.
- **Assessment 04 (Auth, RBAC & AI Security):** `bcryptjs` password hashing, short-lived JWT access tokens, refresh-token rotation with reuse-family revocation, server-side RBAC, cross-tenant isolation, prompt-injection blocking, and human-in-the-loop approval for AI write proposals.
- **Assessment 05 (Python Processing & AI Pipeline):** Generator-based streaming CSV export processor (`O(1)` memory), benchmark script, and resumable/idempotent AI knowledge pipeline (`worksphere_processor`).
- **Assessment 06 (FastAPI Analytics & AI Retrieval):** Independently runnable FastAPI service (`analytics_service`) with `X-Service-Token` auth, `/health`, `/ready`, bounded concurrency, project health/workload/cycle-time analytics, and grounded QA.
- **Assessment 07 (Real-Time/Background Jobs & Stateful Agentic Workflow):** PostgreSQL-backed `ResilientJobQueue` with deduplication, retries, dead-letter queue + requeue recovery, idempotent `WorkflowEngine`, and FastAPI bounded state-graph workflow (`plan -> retrieve -> propose_action -> await_human_approval -> completed | escalated`).
- **Assessment 08 (Third-Party Integrations):** HMAC-SHA256 webhook verification with `timingSafeEqual` and duplicate `webhook_events` deduplication + `LocalStorageAdapter` for file attachments.
- **Assessment 09 (Docker & Environments):** `Dockerfile.frontend`, `backend/Dockerfile`, `python/Dockerfile`, `docker-compose.yml`, `.env.example` templates.
- **Assessment 10 (Git & Prompt Versioning):** Meaningful commit history, `.github/CODEOWNERS`, `.github/PULL_REQUEST_TEMPLATE.md`, `prompts/registry.json`.
- **Assessment 11 (CI/CD Pipeline):** `.github/workflows/ci.yml` covering lint, typecheck, frontend/backend/Python tests, deterministic AI evaluation gate, and Docker builds.
- **Assessment 12 (Testing Strategy):** Automated frontend Vitest (`29`), backend Supertest (`12`), Python pytest (`5`), plus Playwright E2E spec (`e2e/worksphere.spec.ts`).
- **Assessment 13 (API Documentation):** `/api/docs` Swagger UI, `docs/api/openapi.yaml`, `docs/api/WorkSphere.postman_collection.json`, `docs/api/ai-tools.schema.json`.
- **Assessment 14 (Deployment Prep):** `deploy/nginx/worksphere.conf`, `scripts/backup-db.sh`, `scripts/restore-db.sh`, `docs/DEPLOYMENT.md`.
- **Assessment 15 (Architecture & Incident Response):** `docs/ARCHITECTURE.md` (Mermaid diagrams), `docs/INCIDENT_RESPONSE.md`, optimistic concurrency `version` conflict (`409`) + idempotent workflow/notification recovery.

## 5. Pending / External Environment Dependencies
- Running Docker Compose / external PostgreSQL 16 / Redis 7 on a host with Docker & PostgreSQL installed.
- Provisioning production cloud VM/domain/TLS certificates and optional hosted LLM `AI_API_KEY`.

## 6. Testing Status & Actual Results
- **Frontend Unit & Component Tests (`npm test`):** 7/7 test files, **29/29 tests passed**; `npm run typecheck` passed; `npm run lint` passed; `npm run build` passed (24 static routes).
- **Playwright E2E Browser Tests (`npm run test:e2e`):** **2/2 tests passed** in headless Chrome against live Next.js (`:3110`) + Express (`:4000`) + FastAPI (`:8000`) servers (JWT login, Managed Projects, grounded Server AI chat + citations, and Team Member RBAC denial on `/platform-admin`).
- **Backend (`cd backend; npm test`):** 3/3 test files, **12/12 tests passed**; `npm run typecheck` passed; `npm run build` passed.
- **Python (`pytest python/tests -v`):** **5/5 tests passed**.
- **Live 3-Tier Smoke Test:** Verified FastAPI (`:8000`) + Express (`:4000`) + Next.js (`:3108`) end-to-end (`fastapiHealth: 200`, `backendReady: "ready"`, `analyticsSource: "fastapi"`, `aiSources: 5`, `frontendLogin: 200`).

## 7. Next Recommended Development Step
Deploy the pushed `main` branch via `docker compose up --build -d` on a Docker-enabled host or cloud VM per `docs/DEPLOYMENT.md`.
