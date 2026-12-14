# WorkSphere Backend API (`backend/`)

Node.js + Express + TypeScript REST API implementing Assessments 02, 03, 04, 07, 08, 13, and 15.

## Setup & Run

```powershell
cd backend
npm install
npm run dev
```

- Default server URL: `http://localhost:4000`
- OpenAPI / Swagger UI: `http://localhost:4000/api/docs`
- Health / Readiness / Metrics: `GET /health`, `GET /ready`, `GET /metrics`
- Default embedded PostgreSQL SQL mode (`DB_MODE=pgmem`) automatically runs SQL migrations (`src/db/migrations/`) and seeds demo accounts (demo password: `WorkSphere#2026`).
- To use an external PostgreSQL 16 instance, set `DB_MODE=postgres` and `DATABASE_URL=postgresql://...` in `backend/.env` (see `backend/.env.example`).

## Scripts

- `npm run dev` — Start development API with hot reload
- `npm run migrate` — Run SQL migrations + seed script
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run build` — Compile TypeScript to `dist/`
- `npm test` — Run all Vitest + Supertest integration, security, concurrency, and AI tests
- `npm run test:ai-eval` — Run deterministic AI safety & evaluation suite
