# WorkSphere – Assessment 01: Frontend Architecture

**WorkSphere** is a Multi-Tenant Project Management & Workflow Automation SaaS platform. This repository implements **Assessment 01 (Frontend Architecture)** and its **AI & Agentic Engineering Extension (AI-Assisted User Experience)** using Next.js App Router, TypeScript, Tailwind CSS, TanStack Query, React Hook Form, Zod, and Vitest.

> **Scope & Security Notice:** Assessment 01 implements frontend architecture, role-specific layouts, reusable forms/UI components, and a deterministic mock AI assistant experience using in-memory/localStorage mock adapters. Backend APIs, PostgreSQL persistence, FastAPI analytics, Redis/job queues, and authoritative server-side RBAC belong to Assessments 02–15 and are intentionally excluded.

---

## Technology Stack

- **Framework:** Next.js 15.5.29 (App Router)
- **Language:** TypeScript (`strict: true`)
- **UI & Styling:** React 19, Tailwind CSS 3.4, Lucide React
- **Server-State Management:** TanStack Query (`@tanstack/react-query`)
- **Forms & Validation:** React Hook Form + Zod (`@hookform/resolvers/zod`)
- **Testing:** Vitest 3.2.7 + React Testing Library + `@testing-library/jest-dom`

---

## Installation & Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Environment configuration (optional):**
   Copy `.env.example` to `.env.local` if you want to adjust public defaults:
   ```bash
   cp .env.example .env.local
   ```
   Supported public variables (no secrets):
   - `NEXT_PUBLIC_APP_NAME=WorkSphere`
   - `NEXT_PUBLIC_DATA_ADAPTER=mock`
   - `NEXT_PUBLIC_AI_ASSISTANT_ENABLED=true`
   - `NEXT_PUBLIC_AI_PROVIDER=mock`

   > Never store API keys or secrets in `NEXT_PUBLIC_*` variables or commit `.env` files.

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Starts Next.js development server at `http://localhost:3000` |
| `npm run build` | Builds optimized production Next.js bundle and runs Next.js lint/type checks |
| `npm run start` | Serves the production build |
| `npm run typecheck` | Runs `tsc --noEmit` strict TypeScript verification |
| `npm run lint` | Runs Next.js ESLint checks |
| `npm test` | Runs all Vitest + React Testing Library tests once |
| `npm run test:watch` | Runs Vitest in watch mode |

---

## Application Routes & Roles

| Role | Demo Email | Route Prefix | Sub-Routes & Scope |
| :--- | :--- | :--- | :--- |
| **Platform Administrator** | `admin@worksphere.demo` | `/platform-admin` | `/platform-admin`, `/tenants`, `/governance`, `/profile` (cross-tenant platform overview) |
| **Organization Owner** | `owner@acme.demo` (or `owner@nova.demo`) | `/organization` | `/organization`, `/projects`, `/tasks`, `/team`, `/profile` (scoped to owner's tenant) |
| **Project Manager** | `pm@acme.demo` | `/project-manager` | `/project-manager`, `/projects`, `/tasks`, `/workflows`, `/profile` (scoped to manager's tenant) |
| **Team Member** | `member@acme.demo` | `/member` | `/member`, `/tasks` (assigned tasks), `/projects`, `/profile` (scoped to member's tenant) |
| **Public / Auth** | — | `/`, `/login`, `/register` | Landing page, mock sign-in with demo role launcher, mock workspace registration |

---

## Feature Overview

- **Four Role-Specific Layouts & Navigation:** Tailored sidebars, responsive mobile drawer, headers, notifications, and KPI dashboards for Platform Administrator, Organization Owner, Project Manager, and Team Member.
- **Mock Authentication & Protected Routes:** Login, Registration (with collision-safe unique tenant IDs), Profile management, one-click Demo Role Switcher, and `RoleGuard` unauthorized access screens.
- **Projects & Tasks Workspaces:** Search and status filtering, Zod-validated creation modals, inline task status updates, and explicit loading, empty, and error/retry states.
- **AI & Agentic Engineering Extension:** Provider-independent `AiServiceProvider` with deterministic `MockAiProvider`, progressive streaming, request cancellation (`AbortController`), conversation history, grounded `Sources & Data Used` citations (`Verified Fact` vs `AI Suggestion`), feedback, human answer correction, cross-tenant refusal, provider outage fallback, intelligent form drafting, and global disable/enable controls.

---

## Project Structure

```text
src/
  app/
    (auth)/            # /login, /register
    (dashboard)/       # /platform-admin, /organization, /project-manager, /member
  components/
    common/            # RoleGuard, LoadingState, EmptyState, ErrorState, UnauthorizedState
    dashboard/         # MetricCards
    forms/             # FormField
    navigation/        # DashboardShell (responsive sidebar, mobile drawer, notifications, role switcher)
    ui/                # Button, Card, Badge, Input, Textarea, Select, Dialog, DataTable
  config/              # App config, role metadata, role navigation maps
  features/
    ai-assistant/      # AiAssistantDrawer
    auth/              # LoginForm, RegisterForm, ProfileWorkspace
    dashboard/         # RoleDashboardView, OrganizationTeamView, ProjectManagerWorkflowsView
    projects/          # ProjectsWorkspace, CreateProjectForm
    tasks/             # TasksWorkspace, CreateTaskForm
  hooks/               # TanStack Query hooks
  lib/                 # Zod schemas and formatting utilities
  providers/           # QueryProvider, AuthProvider, AiAssistantProvider, AppProviders
  services/
    ai/                # AiServiceProvider + MockAiProvider
    auth/              # AuthServiceAdapter + MockAuthAdapter
    dashboard/         # DashboardServiceAdapter + MockDashboardAdapter
    mock/              # Multi-tenant synthetic seed data
    projects/          # ProjectServiceAdapter + MockProjectAdapter
    tasks/             # TaskServiceAdapter + MockTaskAdapter
  tests/               # Vitest + React Testing Library suites
  types/               # TypeScript domain, auth, and AI contracts
docs/
  ASSESSMENT_01.md
  AI_ASSISTANT_ARCHITECTURE.md
  evidence/
    EVIDENCE_CHECKLIST.md
    test-and-build-output.txt
PROJECT_CONTEXT.md
```

---

## How to Run & Demonstrate

1. Start the app with `npm run dev` and visit [http://localhost:3000](http://localhost:3000).
2. Click **Open Demo Login** (`/login`) and test form validation with invalid inputs, or click any **Demo Role Quick Launch** card.
3. Verify protected routes by signing in as `Team Member` and visiting `/platform-admin` directly — `RoleGuard` renders `Unauthorized Workspace Access` with a return link to `/member`.
4. Open **Projects** and **Tasks** to test search/status filters, Zod-validated creation modals (`New Project`, `New Task`), inline task status updates, empty search states, and the **Simulate error state** recovery toggle.
5. Open the **AI Assistant** drawer from the top header to test progressive streaming, source citations (`Verified Fact` vs `AI Suggestion`), `Stop` request cancellation, conversation history, `Helpful`/`Needs work` feedback, `Correct answer` inline editing, cross-tenant query refusal (e.g., querying `Nova FinTech` while signed into `Acme Cloud Corp`), **Simulate provider failure**, and **Disable AI feature**.

---

## Testing & Verification Results

Run the automated test suite and static checks:
```bash
npm test
npm run typecheck
npm run build
```

Latest verified results (archived in [`docs/evidence/test-and-build-output.txt`](docs/evidence/test-and-build-output.txt)):
- **`npm test`:** **7/7 test files passed, 29/29 tests passed, 0 errors, 0 warnings**
  - `src/tests/role-guard.test.tsx` (3 passed)
  - `src/tests/ui-components.test.tsx` (4 passed)
  - `src/tests/navigation-and-roles.test.tsx` (5 passed)
  - `src/tests/tenant-isolation.test.tsx` (3 passed)
  - `src/tests/projects-and-tasks.test.tsx` (2 passed)
  - `src/tests/forms-validation.test.tsx` (6 passed)
  - `src/tests/ai-assistant.test.tsx` (6 passed)
- **`npm run typecheck`:** Passed (exit code `0`)
- **`npm run build`:** Passed (exit code `0`, 24/24 static routes generated)

---

## Documentation Index

- [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) — Living context, architecture decisions, test status, and remaining assessments.
- [`docs/ASSESSMENT_01.md`](docs/ASSESSMENT_01.md) — Detailed frontend architecture, role boundaries, and backend integration contract.
- [`docs/AI_ASSISTANT_ARCHITECTURE.md`](docs/AI_ASSISTANT_ARCHITECTURE.md) — AI service boundary, streaming/cancellation workflow, and tenant safety design.
- [`docs/evidence/EVIDENCE_CHECKLIST.md`](docs/evidence/EVIDENCE_CHECKLIST.md) — Submission evidence checklist and screenshot capture guide.
