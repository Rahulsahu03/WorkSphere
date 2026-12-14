# WorkSphere Incident Response Runbook & Controlled Drills (Assessment 15)

## 1. Incident Drill Matrix & Verified Controls

| Drill Scenario | Detection Signal | Containment & Recovery Mechanism | Automated Verification |
| :--- | :--- | :--- | :--- |
| **1. Stale Concurrent Task Updates** | `409 Conflict` (`CONFLICT` code) in HTTP responses & `activity_events` | Optimistic locking (`tasks.version`); UI displays reload conflict banner instead of silent overwrite | `backend/tests/concurrency-and-workflows.test.ts` |
| **2. Duplicate Background Job Retries** | Repeated `idempotency_key` inserts on `background_jobs` / `workflow_executions` | Unique constraints (`UNIQUE(organization_id, idempotency_key)`) prevent duplicate notifications/runs | `backend/tests/concurrency-and-workflows.test.ts` |
| **3. Redis Outage** | `GET /ready` reports `redisConfigured: false` or Redis timeout | `ResilientJobQueue` persists & processes jobs directly via PostgreSQL `background_jobs` table | Verified locally with `REDIS_URL=""` |
| **4. External Email / Worker Failure** | `background_job_failed` structured warn logs; `status = 'dead_letter'` | Bounded retries (`max_attempts`), dead-letter isolation, `POST /api/v1/jobs/:id/requeue` recovery | `backend/tests/concurrency-and-workflows.test.ts` |
| **5. Attempted Cross-Tenant Access** | `403`/`404` responses + `outcome = 'denied'` in `audit_logs` | Server `req.actor.organizationId` scoping on every SQL query, attachment download, and AI chunk query | `backend/tests/auth-and-rbac.test.ts`, `ai-eval.test.ts` |
| **6. Database Latency / Outage** | `GET /ready` returns `503` (`checks.database: 'down'`) | Readiness probe removes unhealthy instance from load balancer; transactions roll back cleanly | `PgMemDbClient` / `PostgresDbClient` transaction rollback |
| **7. AI Provider Outage / Cost Spike** | `503 SERVICE_UNAVAILABLE` (`SIMULATED_PROVIDER_FAILURE`) or timeout | Bounded retries, `AI_ENABLED=false` kill switch, deterministic mock fallback; core PM APIs stay 200 OK | `backend/tests/ai-eval.test.ts` |
| **8. Prompt Injection / Unsafe Tool Proposal** | `PROMPT_INJECTION_BLOCKED` in `ai_requests`; `403` on unauthorized approval | Input sanitizer blocks injection patterns; write tools require `organization_owner`/`project_manager` approval | `backend/tests/ai-eval.test.ts`, `python/tests/` |

---

## 2. Standard Incident Response Procedure
1. **Detect:** Inspect structured JSON logs by `X-Request-Id` (`correlationId`), `/ready`, `/metrics`, and `audit_logs`.
2. **Contain:** If AI or a downstream webhook misbehaves, toggle `AI_ENABLED=false` or `AI_PROVIDER=mock` (or pause affected `workflow_rules` via `PATCH /api/v1/workflows/:id/toggle`).
3. **Recover:** Requeue dead-letter jobs (`POST /api/v1/jobs/:id/requeue`), verify `tasks.version` & `activity_events` integrity, or roll back prompt version in `prompts/registry.json`.
4. **Prevent:** Add a regression test in `backend/tests/` or `python/tests/` covering the failure mode before closing the incident.
