# AI Assistant Architecture – Assessment 01 Extension

## 1. Design Goals
The AI & Agentic Engineering Extension for Assessment 01 integrates a helpful, responsive, and safe AI workflow into WorkSphere without making AI mandatory or coupling UI components to any specific LLM vendor.

---

## 2. Provider-Independent Service Boundary

`src/services/ai/ai-adapter.ts` defines `AiServiceProvider`:
- `streamChat(params)`: Returns an `AsyncGenerator<AiStreamChunk>` supporting progressive token/chunk streaming and `AbortSignal` cancellation.
- `assistForm(request, options)`: Generates structured form draft suggestions (`description`, `recommendedPriority`, `recommendedTags`, `explanation`, `sources`).

### Deterministic Mock Provider (`MockAiProvider`)
For Assessment 01, `src/services/ai/mock-ai-provider.ts` provides deterministic responses with zero external network calls and zero frontend API keys:
- **Overdue & Risk Q&A:** Inspects authorized tenant projects and tasks to report overdue deliverables and at-risk projects.
- **Natural-Language Search:** Matches keywords (priority, status, domain tags) across authorized tenant records.
- **Project Summarization:** Summarizes active progress, milestone completion, and suggested next focus.
- **Intelligent Form Assistance:** Generates editable draft descriptions and priority/tag suggestions inside `CreateProjectForm` and `CreateTaskForm`.

---

## 3. End-to-End AI Workflow

1. **User Prompt / Form Assist Trigger:** User enters a prompt in `AiAssistantDrawer` (or clicks `Draft with AI` / `Suggest checklist with AI` in forms).
2. **Context Attachment:** `AiAssistantProvider` attaches `AiRequestContext` (`userId`, `userName`, `role`, `organizationId`, `organizationName`, `activeRoute`) and an `AbortController` signal.
3. **Tenant Boundary Check:** `MockAiProvider` inspects prompts against `getRestrictedTermsForTenant(organizationId)` (covering all other seeded organizations and cross-tenant project/task IDs) and refuses cross-tenant queries for non-platform-admin roles.
4. **Authorized Retrieval & Streaming:** Queries `projectService` and `taskService` scoped to `context.organizationId` (plus `assigneeOnly` for `team_member`) and yields `AiStreamChunk` deltas incrementally.
5. **Cancellation / Failure Handling:** Clicking `Stop` aborts the `AbortController` cleanly (`[Generation stopped by user]`); provider failures surface a safe `Provider Unavailable` fallback without impacting core Projects/Tasks workflows. Provider unmount also aborts active streams to prevent post-unmount state updates.
6. **Human Feedback & Correction:** Users can rate answers (`Helpful` / `Needs work`) or edit/override responses via `Correct answer` (`Corrected by user`).

---

## 4. Compliance with Assessment 01 AI Requirements

| Requirement | Implementation |
| :--- | :--- |
| **Responsive UI** | Slide-over `AiAssistantDrawer` adapting cleanly across mobile, tablet, and desktop viewports (`Escape` close supported) |
| **Streaming / Progressive Output** | `AsyncGenerator` chunk streaming rendered incrementally in `AiMessageBubble` |
| **Loading Indicators** | `Streaming...` badge, live progress placeholder, and disabled duplicate submission |
| **Error States & Graceful Degradation** | `Simulate provider failure` toggle + safe `Provider Unavailable` banner; core project/task workflows stay 100% functional |
| **Request Cancellation** | `AbortController` wired to `Stop` button (`cancelActiveRequest`) cleanly aborts active stream |
| **Conversation History** | Tenant- and role-scoped threads in `AiAssistantProvider` with thread switcher and `New conversation` |
| **User Feedback** | `Helpful` / `Needs work` rating buttons stored on each assistant message |
| **User Answer Correction** | Inline `Correct answer` editor stores human-verified text with `Corrected by user` badge |
| **Source References & Grounding** | `Sources & Data Used` panel showing exact Project/Task IDs, `Verified Fact` badges, and `AI Suggestion` separation |
| **Optional & Disableable** | Header/drawer `Disable AI feature` control and Profile toggle hide AI UI & form-assist triggers cleanly |
