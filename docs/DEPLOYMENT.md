# WorkSphere Deployment & Operations Guide (Assessments 09 & 14)

## 1. Local Full-Stack Execution (Without Docker)
1. **Start Express Core API (`:4000`):**
   ```powershell
   cd backend
   npm install
   npm run dev
   ```
   Defaults to embedded PostgreSQL SQL mode (`DB_MODE=pgmem`) when `DATABASE_URL` is unset, automatically applies migrations, and seeds demo accounts (password: `WorkSphere#2026`).
2. **Start Python FastAPI Analytics Service (`:8000`, optional):**
   ```powershell
   $env:PYTHONPATH="python"
   python\.venv\Scripts\python.exe -m uvicorn analytics_service.main:app --port 8000
   ```
3. **Start Next.js Frontend (`:3000`):**
   ```powershell
   npm run dev
   ```

---

## 2. Managed Cloud Deployment (Option A: Neon + Render + Vercel)
1. **PostgreSQL (`Neon`):** Create a Neon database and copy `DATABASE_URL` (`postgresql://...?sslmode=require`).
2. **Backend + FastAPI (`Render`):** Use [`render.yaml`](../render.yaml) via **Render -> New -> Blueprint** pointing to `Rahulsahu03/WorkSphere`.
   - Set `SERVICE_SHARED_SECRET` to the same random value on both `worksphere-analytics` and `worksphere-backend`.
   - Deploy `worksphere-analytics` first, copy its `https://...onrender.com` URL into `ANALYTICS_SERVICE_URL` on `worksphere-backend`, and paste Neon's `DATABASE_URL`.
3. **Frontend (`Vercel`):** Import `Rahulsahu03/WorkSphere` at root `.` and set:
   - `NEXT_PUBLIC_DATA_ADAPTER=api`
   - `NEXT_PUBLIC_API_BASE_URL=https://<your-render-backend>.onrender.com/api/v1`
   - `NEXT_PUBLIC_AI_ASSISTANT_ENABLED=true`
4. Update `CORS_ORIGIN` on `worksphere-backend` to your exact Vercel `https://...vercel.app` URL.

---

## 3. Containerized Deployment (Option B: Docker Compose)
```bash
cp .env.example .env
docker compose up --build -d
```
Services started:
- `postgres` (`postgres:16-alpine` on internal `worksphere_internal` network)
- `redis` (`redis:7-alpine` with AOF persistence on internal network)
- `analytics` (Python FastAPI `:8000` on internal network)
- `backend` (Node.js/Express `:4000` with `DB_MODE=postgres` and migrations run on startup)
- `frontend` (Next.js `:3000`)

---

## 3. Production Reverse Proxy, TLS & Security Controls
- Terminate HTTPS with [`deploy/nginx/worksphere.conf`](../deploy/nginx/worksphere.conf) (TLS 1.2/1.3 + HSTS).
- Never publish PostgreSQL (`5432`), Redis (`6379`), or FastAPI (`8000`) ports to the public internet.
- Store production secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`, `AI_API_KEY`, `SERVICE_SHARED_SECRET`, `WEBHOOK_SIGNING_SECRET`) exclusively in host/cloud secret managers, never in Git.
- Verify health & readiness probes:
  - Express: `GET /health` and `GET /ready`
  - FastAPI: `GET /health` and `GET /ready`

---

## 4. Database Backup & Restore Verification
```bash
DATABASE_URL=postgresql://... ./scripts/backup-db.sh ./backups
DATABASE_URL=postgresql://... ./scripts/restore-db.sh ./backups/worksphere-<TIMESTAMP>.sql.gz
```
After restoring into a staging database, verify schema integrity (`SELECT COUNT(*) FROM organizations; SELECT COUNT(*) FROM tasks;`).

---

## 5. Rollback & AI Feature Flag Degradation
- Set `AI_ENABLED=false` (or `AI_PROVIDER=mock`) in backend environment to disable or fall back AI immediately without impacting core WorkSphere project/task operations.
- Revert prompt templates via [`prompts/registry.json`](../prompts/registry.json) (`activePromptVersion` -> `rollbackPromptVersion`).
