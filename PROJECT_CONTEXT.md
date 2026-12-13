# PROJECT_CONTEXT.md

## 1. Project Overview
**WorkSphere** is a Multi-Tenant Project Management & Workflow Automation SaaS platform designed for multiple organizations to plan projects, assign work, collaborate, automate workflows, track delivery, and analyze team performance with strict tenant isolation.

## 2. Current Assessment and Scope
- **Active Assessment:** Assessment 01 – Frontend Architecture (including the AI & Agentic Engineering Extension: AI-assisted user experience).
- **Out of Scope (Not Started):** Assessments 02–15 (Node.js/Express core API, PostgreSQL schema, FastAPI analytics service, Redis/job queues, Docker, CI/CD, Playwright E2E, etc.).
- **Frontend Boundary:** Uses clearly documented mock authentication and service adapters for frontend development and testing. Frontend route protection is strictly UX/navigation gating, not production security.

## 3. Technology Stack
- **Framework:** Next.js 15.5.29 (App Router)
- **Language:** TypeScript 5 (`strict: true`)
- **UI & Styling:** React 19, Tailwind CSS 3.4, Lucide React
- **Server-State / Data Fetching:** TanStack Query (`@tanstack/react-query`)
- **Forms & Validation:** React Hook Form + Zod (`@hookform/resolvers/zod`)
- **Testing:** Vitest 3.2.7 + React Testing Library + `@testing-library/jest-dom` + `jsdom`

## 4. Completed Features
- Next.js App Router TypeScript + Tailwind CSS + Vitest project initialized and verified (`npm run typecheck`, `npm run build`, `npm test`).
- Scalable folder architecture (`src/app`, `src/components`, `src/features`, `src/hooks`, `src/lib`, `src/services`, `src/providers`, `src/types`, `src/config`, `src/tests`, `docs`).
- Reusable UI & state design system (`Button`, `Card`, `Badge`, `Input`, `Textarea`, `Select`, `Dialog`, `DataTable`, `FormField`, `LoadingState`, `EmptyState`, `ErrorState`, `UnauthorizedState`).
- Mock Auth Adapter (`MockAuthAdapter` + `AuthProvider`) with Login, Registration (with collision-safe unique tenant IDs), Profile update, Demo Role Switcher, and `RoleGuard` protected routes.
- Four role-specific dashboard layouts & navigation experiences (`Platform Administrator`, `Organization Owner`, `Project Manager`, `Team Member`) with responsive sidebar, accessible mobile drawer (`Escape` close, `aria-modal`), notifications popover, and profile access.
- Projects, Tasks, Teams & Access, and Workflow Rules views scoped strictly to the active organization (`ProjectsWorkspace`, `CreateProjectForm`, `TasksWorkspace`, `CreateTaskForm`, `OrganizationTeamView`, `ProjectManagerWorkflowsView`) powered by TanStack Query hooks and React Hook Form + Zod validation.
- AI & Agentic Engineering Extension (`AiServiceProvider`, `MockAiProvider`, `AiAssistantProvider`, `AiAssistantDrawer`) with progressive streaming, request cancellation (`AbortController` + unmount abort guard), conversation history, grounded `Sources & Data Used` citations, `Verified Fact` vs `AI Suggestion` badges, user feedback, inline answer correction, dynamic cross-tenant prompt boundary refusal, provider outage simulation & safe fallback, intelligent form assistance, and global enable/disable controls.
- Automated Vitest + React Testing Library test suite (7 test files, 29 passing tests, zero warnings/errors).
- Documentation and submission evidence completed (`README.md`, `docs/ASSESSMENT_01.md`, `docs/AI_ASSISTANT_ARCHITECTURE.md`, `docs/evidence/EVIDENCE_CHECKLIST.md`, `docs/evidence/test-and-build-output.txt`, and 13 verified UI screenshots in `docs/evidence/screenshots/`, `PROJECT_CONTEXT.md`).

## 5. Pending Features
- Optional: Capture extra PNG screenshots for AI provider-failure banner / stream-cancellation UI (already covered by `src/tests/ai-assistant.test.tsx`).
- Assessment 02 – Node.js/Express core REST APIs (out of scope for Assessment 01).
- Assessment 03 – PostgreSQL data model & migrations (out of scope for Assessment 01).
- Assessment 04 – Server-side JWT/refresh rotation & RBAC enforcement (out of scope for Assessment 01).
- Assessments 05–15 (Python processing, FastAPI analytics, real-time/queues, third-party integrations, Docker, CI/CD, Playwright E2E, OpenAPI, deployment, incident drills).

## 6. Current Folder Structure
```text
.
├── .env.example
├── .gitignore
├── PROJECT_CONTEXT.md
├── README.md
├── docs/
│   ├── AI_ASSISTANT_ARCHITECTURE.md
│   ├── ASSESSMENT_01.md
│   └── evidence/
│       ├── EVIDENCE_CHECKLIST.md
│       ├── screenshots/ (13 captured PNG/JPG screenshots)
│       └── test-and-build-output.txt
├── next.config.ts
├── package.json
├── postcss.config.mjs
├── tailwind.config.ts
├── tsconfig.json
├── vitest.config.ts
└── src/
    ├── app/
    │   ├── (auth)/
    │   │   ├── layout.tsx
    │   │   ├── login/page.tsx
    │   │   └── register/page.tsx
    │   ├── (dashboard)/
    │   │   ├── member/ (layout, page, profile, projects, tasks)
    │   │   ├── organization/ (layout, page, profile, projects, tasks, team)
    │   │   ├── platform-admin/ (layout, page, governance, profile, tenants)
    │   │   └── project-manager/ (layout, page, profile, projects, tasks, workflows)
    │   ├── globals.css
    │   ├── layout.tsx
    │   └── page.tsx
    ├── components/
    │   ├── common/ (role-guard.tsx, state-views.tsx)
    │   ├── dashboard/ (metric-cards.tsx)
    │   ├── forms/ (form-field.tsx)
    │   ├── navigation/ (dashboard-shell.tsx)
    │   └── ui/ (badge.tsx, button.tsx, card.tsx, dialog.tsx, input.tsx, table.tsx)
    ├── config/ (app.ts, navigation.ts, roles.ts)
    ├── features/
    │   ├── ai-assistant/ (ai-assistant-drawer.tsx)
    │   ├── auth/ (login-form.tsx, profile-workspace.tsx, register-form.tsx)
    │   ├── dashboard/ (organization-team-view.tsx, project-manager-workflows-view.tsx, role-dashboard-view.tsx)
    │   ├── projects/ (create-project-form.tsx, projects-workspace.tsx)
    │   └── tasks/ (create-task-form.tsx, tasks-workspace.tsx)
    ├── hooks/ (use-workspace-queries.ts)
    ├── lib/ (utils.ts, validation.ts)
    ├── providers/ (ai-provider.tsx, app-providers.tsx, auth-provider.tsx, query-provider.tsx)
    ├── services/
    │   ├── ai/ (ai-adapter.ts, mock-ai-provider.ts)
    │   ├── auth/ (auth-adapter.ts, mock-auth-adapter.ts)
    │   ├── dashboard/ (dashboard-adapter.ts, mock-dashboard-adapter.ts)
    │   ├── mock/ (seed-data.ts)
    │   ├── projects/ (project-adapter.ts, mock-project-adapter.ts)
    │   └── tasks/ (task-adapter.ts, mock-task-adapter.ts)
    ├── tests/
    │   ├── ai-assistant.test.tsx
    │   ├── forms-validation.test.tsx
    │   ├── navigation-and-roles.test.tsx
    │   ├── projects-and-tasks.test.tsx
    │   ├── role-guard.test.tsx
    │   ├── setup.ts
    │   ├── tenant-isolation.test.tsx
    │   ├── test-utils.tsx
    │   └── ui-components.test.tsx
    └── types/ (ai.ts, auth.ts, domain.ts)
```

## 7. Important Files and Their Purpose
- `src/providers/auth-provider.tsx` & `src/services/auth/mock-auth-adapter.ts`: Mock authentication state, demo role switching, collision-safe registration, and profile updates.
- `src/components/common/role-guard.tsx`: Frontend route protection showing loading, sign-in prompt, or `UnauthorizedState`.
- `src/components/navigation/dashboard-shell.tsx` & `src/config/navigation.ts`: Role-specific sidebar navigation, responsive mobile drawer, notifications, and AI assistant trigger.
- `src/services/ai/ai-adapter.ts` & `src/services/ai/mock-ai-provider.ts`: Provider-agnostic AI interface and deterministic mock AI engine with dynamic tenant boundary enforcement.
- `src/features/ai-assistant/ai-assistant-drawer.tsx`: Responsive AI assistant UI supporting streaming, cancellation, conversation history, feedback, corrections, and citations.
- `src/features/projects/`, `src/features/tasks/`, & `src/features/dashboard/`: Tenant-scoped project/task listings, team & workflow views, search/filters, Zod forms, and error/empty/loading states.

## 8. Known Bugs and Issues
- None currently blocking Assessment 01. Earlier React `act(...)` warning from Next.js `Link` prefetching in jsdom and unmount `setIsStreaming` rejection in `AiAssistantProvider` were resolved during final audit.
- No Playwright browser end-to-end tests yet (scheduled in Assessment 12).

## 9. Testing Status
- **Unit & Component Tests (`npm test`):** Passed — 7/7 test files, 29/29 tests, 0 unhandled errors, 0 warnings.
- **Typecheck (`npm run typecheck`):** Passed — exit code 0.
- **Production Build & Lint (`npm run build`):** Passed — exit code 0, 24/24 static routes generated.

## 10. Actual Test Results
- `src/tests/role-guard.test.tsx`: 3 passed
- `src/tests/ui-components.test.tsx`: 4 passed
- `src/tests/navigation-and-roles.test.tsx`: 5 passed
- `src/tests/tenant-isolation.test.tsx`: 3 passed
- `src/tests/projects-and-tasks.test.tsx`: 2 passed
- `src/tests/forms-validation.test.tsx`: 6 passed
- `src/tests/ai-assistant.test.tsx`: 6 passed
- **Total:** 7 test files passed, 29 tests passed, 0 failed, 0 unhandled errors.

## 11. Important Architectural Decisions
- **Adapter Interfaces for Future Backend Swap:** `AuthServiceAdapter`, `ProjectServiceAdapter`, `TaskServiceAdapter`, `DashboardServiceAdapter`, and `AiServiceProvider` isolate UI components from mock storage so Assessment 02+ REST APIs can be plugged in cleanly.
- **Role Route Groups with Shared Feature Modules:** Dedicated route trees (`/platform-admin`, `/organization`, `/project-manager`, `/member`) enforce distinct layouts and navigation configs while reusing tenant-scoped client views.
- **Graceful AI Degradation:** AI is completely optional (`isEnabled` toggle) and isolated so provider failures or disabling AI never break project or task workflows.

## 12. Mock Implementations and Their Limitations
- `MockAuthAdapter` persists demo sessions in `localStorage` without cryptographic JWTs, password hashing, or server-side verification.
- `MockProjectAdapter`, `MockTaskAdapter`, and `MockDashboardAdapter` store data in client memory initialized from `src/services/mock/seed-data.ts`; newly created items reset on full page reload.
- `MockAiProvider` uses deterministic keyword/record matching rather than a real LLM or vector database.

## 13. Next Recommended Development Step
Push the Assessment 01 `main` branch to GitHub (`git remote add origin ...` + `git push -u origin main`), then proceed to **Assessment 02 – Node.js/Express Core API** when ready.
