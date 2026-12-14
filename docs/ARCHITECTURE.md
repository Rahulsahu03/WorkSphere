# WorkSphere System Architecture, ER Diagram & Data Flow (Assessments 03 & 15)

## 1. Service Boundaries & Data Ownership

| Service | Port | Responsibility | Authoritative Data Owned |
| :--- | :--- | :--- | :--- |
| **Next.js App Router Frontend** | `:3000` | Responsive role-specific UI, React Query caching, Zod form validation, AI Drawer | UI/client state only (never authoritative) |
| **Node.js / Express Core API** | `:4000` | Auth/JWT/Refresh rotation, RBAC, CRUD APIs, optimistic concurrency, workflow engine, uploads, webhooks, AI gateway | System of record via PostgreSQL |
| **PostgreSQL Database** | `:5432` | Multi-tenant relational persistence, transactions, unique constraints, AI retrieval chunks | Authoritative relational & chunk metadata |
| **Redis + Resilient Job Queue** | `:6379` | Async background job broker / caching (falls back cleanly to `background_jobs` table if Redis unavailable) | Transient queue state |
| **Python FastAPI Analytics & AI Service** | `:8000` | Project health, cycle-time, workload analytics, grounded similarity scoring, bounded agentic state graph | Stateless compute + agent checkpoints |

---

## 2. System Architecture Diagram

```mermaid
flowchart LR
  User["Browser (Next.js App Router :3000)"] -->|HTTPS / Bearer JWT| Nginx["Nginx TLS Reverse Proxy"]
  Nginx --> Frontend["Next.js Frontend (:3000)"]
  Nginx --> Backend["Express Core API (:4000)"]
  Backend -->|SQL Transactions| Postgres[("PostgreSQL (:5432)")]
  Backend -->|Queue / Cache| Redis[("Redis (:6379)")]
  Backend -->|X-Service-Token| FastAPI["FastAPI Analytics & Agentic Service (:8000)"]
  Backend -->|Server-Only API Key| LLM["OpenAI-Compatible LLM or Deterministic Mock"]
```

---

## 3. PostgreSQL Entity-Relationship Diagram

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERSHIPS : has
  USERS ||--o{ ORGANIZATION_MEMBERSHIPS : joins
  ORGANIZATIONS ||--o{ INVITATIONS : issues
  ORGANIZATIONS ||--o{ TEAMS : owns
  TEAMS ||--o{ TEAM_MEMBERSHIPS : contains
  ORGANIZATIONS ||--o{ PROJECTS : owns
  PROJECTS ||--o{ MILESTONES : has
  PROJECTS ||--o{ TASKS : contains
  TASKS ||--o{ SUBTASKS : splits_into
  TASKS ||--o{ COMMENTS : receives
  TASKS ||--o{ ATTACHMENTS : stores
  ORGANIZATIONS ||--o{ WORKFLOW_RULES : configures
  WORKFLOW_RULES ||--o{ WORKFLOW_EXECUTIONS : logs
  ORGANIZATIONS ||--o{ NOTIFICATIONS : delivers
  ORGANIZATIONS ||--o{ AUDIT_LOGS : audits
  ORGANIZATIONS ||--o{ AI_DOCUMENT_CHUNKS : indexes
  ORGANIZATIONS ||--o{ AI_ACTION_PROPOSALS : governs
```

---

## 4. End-to-End Request & AI Data Flow

```mermaid
sequenceDiagram
  participant U as User Browser
  participant B as Express API (:4000)
  participant DB as PostgreSQL
  participant AI as AI Provider / FastAPI

  U->>B: POST /api/v1/ai/chat (Bearer JWT)
  B->>B: Verify JWT & Tenant Membership
  B->>B: Prompt Injection & Cross-Tenant Guard
  B->>DB: Query ai_document_chunks WHERE organization_id = actor.orgId AND is_revoked = FALSE
  DB-->>B: Authorized Chunks + Similarity Scores
  B->>AI: Grounded Prompt (No Secrets Logged)
  AI-->>B: Response / Deterministic Fallback
  B->>DB: INSERT ai_requests metadata (no raw secrets)
  B-->>U: NDJSON Stream + Verified Source Citations
```

---

## 5. Concurrency Control & Idempotency Decisions
- **Stale Task Overwrites (Capstone Challenge):** `tasks.version` and `projects.version` enforce optimistic locking (`WHERE id = $1 AND organization_id = $2 AND version = $3`). Conflicting updates return `409 Conflict` with latest server state.
- **Duplicate Job Retries:** `workflow_executions` enforces `UNIQUE(organization_id, idempotency_key)` and `notifications` enforces `UNIQUE(organization_id, idempotency_key)` inside a single PostgreSQL transaction.
- **Duplicate Webhooks:** `webhook_events` enforces `UNIQUE(provider, external_event_id)` after `timingSafeEqual` HMAC-SHA256 verification.
