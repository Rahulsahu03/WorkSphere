# Assessment 01 – Frontend Architecture Documentation

## 1. Objective & Scope
Assessment 01 delivers the WorkSphere Next.js App Router frontend architecture for multi-tenant project management and workflow automation, along with the Assessment 01 AI-assisted user experience extension.

All backend services (Node.js/Express API, PostgreSQL database, FastAPI analytics, Redis/BullMQ queues) belong to Assessments 02–15 and are intentionally mocked via clean TypeScript service interfaces.

---

## 2. Application Routes & Role-Specific Layouts

WorkSphere implements four separate App Router dashboard route groups, each enforcing its role layout via `RoleGuard` and `DashboardShell`:

| Role | Route Prefix | Available Pages | Primary Responsibilities |
| :--- | :--- | :--- | :--- |
| **Platform Administrator** | `/platform-admin` | `/`, `/tenants`, `/governance`, `/profile` | Tenant directory, platform health metrics, global governance status |
| **Organization Owner** | `/organization` | `/`, `/projects`, `/tasks`, `/team`, `/profile` | Organization overview, projects, all tenant tasks, tenant-scoped teams & access |
| **Project Manager** | `/project-manager` | `/`, `/projects`, `/tasks`, `/workflows`, `/profile` | Delivery dashboard, managed projects, task board, tenant-scoped workflow rules |
| **Team Member** | `/member` | `/`, `/tasks`, `/projects`, `/profile` | Personal workspace, assigned tasks, assigned projects, profile |

### Mock Authentication & Security Limitations (Important)
- `MockAuthAdapter` stores the active demo session in browser `localStorage` and validates credentials against seeded synthetic accounts (`admin@worksphere.demo`, `owner@acme.demo`, `pm@acme.demo`, `member@acme.demo`, `owner@nova.demo`).
- Newly registered organizations receive a unique generated `organizationId` (`org-<slug>-<timestamp>`) so they cannot collide with seeded tenant IDs (`org-acme`, `org-nova`, `org-helios`).
- `RoleGuard` prevents rendering mismatched role layouts in the UI and displays `UnauthorizedState` with a safe navigation link back to the user's allowed workspace.
- **This is frontend UX routing protection only.** Authoritative authentication, short-lived JWTs, refresh-token rotation, server-side RBAC, and PostgreSQL tenant isolation MUST be enforced on the backend in Assessments 02–04.

---

## 3. Server vs. Client Component Boundaries
- **Server Components:** Root `src/app/layout.tsx`, landing `src/app/page.tsx`, auth pages, and all dashboard route entry `page.tsx` files remain Server Components that compose client feature workspaces.
- **Client Components:** Interactive providers (`AppProviders`, `AuthProvider`, `AiAssistantProvider`, `QueryProvider`), `RoleGuard`, `DashboardShell`, React Hook Form views, TanStack Query workspaces (`ProjectsWorkspace`, `TasksWorkspace`, `OrganizationTeamView`, `ProjectManagerWorkflowsView`, `RoleDashboardView`), and `AiAssistantDrawer` are explicitly marked `'use client'`.

---

## 4. State Management, Validation & Resilience
- **Server-State Simulation:** TanStack Query (`useDashboardQuery`, `useProjectsQuery`, `useTasksQuery`, and mutations) manages caching, loading states, error recovery (`refetch`), and query invalidation after project/task creation or status updates.
- **Validation:** Every form (`LoginForm`, `RegisterForm`, `ProfileWorkspace`, `CreateProjectForm`, `CreateTaskForm`) uses React Hook Form paired with strict Zod schemas in `src/lib/validation.ts`, exposing accessible field-level `role="alert"` messages.
- **UI Resilience States:** List and dashboard views implement explicit `LoadingState`, `EmptyState`, `ErrorState` (with retry), and `UnauthorizedState` screens. Projects and Tasks views include a `Simulate error state` toggle for interactive testing.
- **Accessibility & Responsiveness:** Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<aside>`), `aria-current="page"`, unique `useId()` / variant-scoped label associations, `Escape`-dismissible dialogs/drawers/popovers, keyboard focus rings, responsive mobile navigation drawer, and horizontally scrollable tables.

---

## 5. Future Backend Integration Requirements (Assessment 02+)
To replace Assessment 01 mock adapters with production services without rewriting UI components:
1. Implement `AuthServiceAdapter` against versioned `/api/v1/auth/*` endpoints with `HttpOnly` refresh cookies / server-verified access tokens.
2. Implement `ProjectServiceAdapter`, `TaskServiceAdapter`, and `DashboardServiceAdapter` backed by Node.js/Express + PostgreSQL enforcing `organization_id` tenant scoping and RBAC server-side.
3. Replace `MockAiProvider` with a backend-proxied LLM/FastAPI service adapter so model API keys remain exclusively on the server.
