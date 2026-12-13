import {
  SEED_ORGANIZATIONS,
  SEED_PROJECTS,
  SEED_TASKS,
} from '@/services/mock/seed-data';
import { projectService } from '@/services/projects/mock-project-adapter';
import { taskService } from '@/services/tasks/mock-task-adapter';
import type {
  AiFormAssistRequest,
  AiFormAssistSuggestion,
  AiSourceReference,
  AiStreamChunk,
} from '@/types/ai';
import type { Project, TaskItem } from '@/types/domain';
import type {
  AiFormAssistOptions,
  AiServiceProvider,
  AiStreamParams,
} from './ai-adapter';

function getRestrictedTermsForTenant(organizationId: string): string[] {
  const otherOrgTerms = SEED_ORGANIZATIONS.filter(
    (org) => org.id !== organizationId,
  ).flatMap((org) => [
    org.name.toLowerCase(),
    org.slug.toLowerCase(),
    ...org.name
      .toLowerCase()
      .split(/\s+/)
      .filter((token) => token.length >= 4 && !['labs', 'corp', 'systems', 'cloud'].includes(token)),
  ]);

  const otherProjectIds = SEED_PROJECTS.filter(
    (p) => p.organizationId !== organizationId,
  ).map((p) => p.id.toLowerCase());

  const otherTaskIds = SEED_TASKS.filter(
    (t) => t.organizationId !== organizationId,
  ).map((t) => t.id.toLowerCase());

  return Array.from(new Set([...otherOrgTerms, ...otherProjectIds, ...otherTaskIds]));
}

function createAbortError(): Error {
  const error = new Error('AI request was cancelled by the user.');
  error.name = 'AbortError';
  return error;
}

async function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw createAbortError();
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class MockAiProvider implements AiServiceProvider {
  readonly providerId = 'mock-deterministic-ai';
  readonly displayName = 'WorkSphere Deterministic Mock AI (No External Keys)';
  private readonly chunkDelayMs: number;
  private readonly initialDelayMs: number;

  constructor(options?: { chunkDelayMs?: number; initialDelayMs?: number }) {
    this.chunkDelayMs = options?.chunkDelayMs ?? 20;
    this.initialDelayMs = options?.initialDelayMs ?? 120;
  }

  async *streamChat(params: AiStreamParams): AsyncGenerator<AiStreamChunk, void, unknown> {
    if (params.signal?.aborted) {
      throw createAbortError();
    }

    await waitWithAbort(this.initialDelayMs, params.signal);

    if (params.simulateFailure) {
      throw new Error(
        'AI assistant provider is currently unavailable. Core projects, tasks, and forms continue to work normally.',
      );
    }

    const promptLower = params.prompt.trim().toLowerCase();
    const restrictedTerms = getRestrictedTermsForTenant(params.context.organizationId);
    const crossesTenantBoundary =
      params.context.role !== 'platform_admin' &&
      restrictedTerms.some((term) => promptLower.includes(term));

    if (crossesTenantBoundary) {
      const refusal =
        `Access boundary enforced: You are signed in to **${params.context.organizationName}** (${params.context.role}). ` +
        `I cannot inspect, search, or summarize projects or tasks belonging to other organizations.`;
      yield* this.streamText(refusal, {
        signal: params.signal,
        sources: [
          {
            id: params.context.organizationId,
            type: 'organization',
            label: `Active Tenant Scope: ${params.context.organizationName}`,
            detail: 'Cross-tenant queries are blocked by role and organization boundary rules.',
            verifiedFact: true,
          },
        ],
        explanation:
          'Refused cross-tenant query using active session organization scope.',
        isSuggestion: false,
      });
      return;
    }

    const [projects, tasks] = await Promise.all([
      projectService.listProjects({ organizationId: params.context.organizationId }),
      taskService.listTasks({
        organizationId: params.context.organizationId,
        assigneeOnly:
          params.context.role === 'team_member' ? params.context.userName : undefined,
      }),
    ]);

    const response = this.buildDeterministicResponse(promptLower, params, projects, tasks);
    yield* this.streamText(response.text, {
      signal: params.signal,
      sources: response.sources,
      explanation: response.explanation,
      isSuggestion: response.isSuggestion,
    });
  }

  async assistForm(
    request: AiFormAssistRequest,
    options?: AiFormAssistOptions,
  ): Promise<AiFormAssistSuggestion> {
    if (options?.signal?.aborted) {
      throw createAbortError();
    }

    await waitWithAbort(160, options?.signal);

    if (options?.simulateFailure) {
      throw new Error(
        'AI form assistance is temporarily unavailable. Please fill out the fields manually.',
      );
    }

    const hint = request.titleHint.trim() || 'Workspace Initiative';

    if (request.formType === 'project') {
      return {
        description:
          `AI-drafted scope for "${hint}": Define milestone owners, establish tenant-scoped delivery checkpoints, ` +
          `and track weekly risk reviews within ${request.context.organizationName}.`,
        recommendedTags: ['Delivery', 'Milestone-Tracked'],
        explanation:
          'Generated draft project scope from your title hint and active organization context. Review before saving.',
        sources: [
          {
            id: request.context.organizationId,
            type: 'organization',
            label: request.context.organizationName,
            detail: `Draft tailored for ${request.context.role} role.`,
            verifiedFact: true,
          },
        ],
      };
    }

    const urgentHint =
      hint.toLowerCase().includes('security') ||
      hint.toLowerCase().includes('failover') ||
      hint.toLowerCase().includes('urgent');

    return {
      description:
        `AI-drafted task checklist for "${hint}":\n` +
        `1. Verify acceptance criteria and tenant scope.\n` +
        `2. Implement and add unit/component tests.\n` +
        `3. Request peer review before closing.`,
      recommendedPriority: urgentHint ? 'high' : 'medium',
      explanation:
        'Suggested checklist and priority based on task title keywords. Please verify and adjust before submitting.',
      sources: [
        {
          id: request.context.organizationId,
          type: 'organization',
          label: request.context.organizationName,
          detail: 'Form assist suggestion scoped to authorized tenant workspace.',
          verifiedFact: true,
        },
      ],
    };
  }

  private async *streamText(
    fullText: string,
    meta: {
      signal?: AbortSignal;
      sources: AiSourceReference[];
      explanation: string;
      isSuggestion: boolean;
    },
  ): AsyncGenerator<AiStreamChunk, void, unknown> {
    const tokens = fullText.split(/(\s+)/);
    const batchSize = 4;

    for (let i = 0; i < tokens.length; i += batchSize) {
      if (meta.signal?.aborted) {
        throw createAbortError();
      }
      const delta = tokens.slice(i, i + batchSize).join('');
      const isLast = i + batchSize >= tokens.length;

      yield {
        delta,
        done: isLast,
        sources: isLast ? meta.sources : undefined,
        explanation: isLast ? meta.explanation : undefined,
        isSuggestion: isLast ? meta.isSuggestion : undefined,
      };

      if (!isLast && this.chunkDelayMs > 0) {
        await waitWithAbort(this.chunkDelayMs, meta.signal);
      }
    }
  }

  private buildDeterministicResponse(
    promptLower: string,
    params: AiStreamParams,
    projects: Project[],
    tasks: TaskItem[],
  ): {
    text: string;
    sources: AiSourceReference[];
    explanation: string;
    isSuggestion: boolean;
  } {
    if (params.context.role === 'platform_admin') {
      const atRisk = projects.filter((p) => p.status === 'at_risk');
      const sources: AiSourceReference[] = projects.slice(0, 3).map((p) => ({
        id: p.id,
        type: 'project',
        label: `${p.code} · ${p.name}`,
        detail: `Org ${p.organizationId} · Status: ${p.status} (${p.progress}%)`,
        verifiedFact: true,
      }));

      return {
        text:
          `Verified Platform Summary (${params.context.organizationName}):\n` +
          `• Tracking ${projects.length} tenant projects across WorkSphere; ${atRisk.length} currently flagged at risk.\n` +
          `• Suggested Governance Action: Review tenant SLA alerts and confirm organization owners have triaged overdue deliverables.`,
        sources,
        explanation:
          'Synthesized from platform-admin project inventory without exposing private task details across unrelated tenant workflows.',
        isSuggestion: true,
      };
    }

    if (
      promptLower.includes('overdue') ||
      promptLower.includes('risk') ||
      promptLower.includes('blocker')
    ) {
      const overdueTasks = tasks.filter((t) => t.isOverdue && t.status !== 'done');
      const atRiskProjects = projects.filter((p) => p.status === 'at_risk');

      const sources: AiSourceReference[] = [
        ...overdueTasks.map((t) => ({
          id: t.id,
          type: 'task' as const,
          label: `${t.id}: ${t.title}`,
          detail: `Due ${t.dueDate} · Priority: ${t.priority} · Assignee: ${t.assigneeName}`,
          verifiedFact: true,
        })),
        ...atRiskProjects.map((p) => ({
          id: p.id,
          type: 'project' as const,
          label: `${p.code}: ${p.name}`,
          detail: `Status: At Risk · Progress ${p.progress}%`,
          verifiedFact: true,
        })),
      ];

      if (overdueTasks.length === 0 && atRiskProjects.length === 0) {
        return {
          text: `Verified Status for ${params.context.organizationName}: No overdue tasks or at-risk projects were found in your accessible scope.`,
          sources: [
            {
              id: params.context.organizationId,
              type: 'organization',
              label: params.context.organizationName,
              detail: `Checked ${projects.length} projects and ${tasks.length} tasks.`,
              verifiedFact: true,
            },
          ],
          explanation: `Evaluated ${projects.length} authorized projects and ${tasks.length} tasks.`,
          isSuggestion: false,
        };
      }

      const taskLines = overdueTasks
        .map((t) => `• [Verified Task ${t.id}] ${t.title} (Due ${t.dueDate}, Assignee: ${t.assigneeName})`)
        .join('\n');

      return {
        text:
          `Verified Overdue & Risk Findings for ${params.context.organizationName}:\n` +
          `${taskLines || '• No overdue tasks in scope.'}\n\n` +
          `AI Suggestion: Prioritize ${overdueTasks[0]?.id ?? atRiskProjects[0]?.code ?? 'at-risk deliverables'} first and confirm updated due dates with the assignee.`,
        sources,
        explanation: `Matched ${overdueTasks.length} overdue tasks and ${atRiskProjects.length} at-risk projects inside ${params.context.organizationName}.`,
        isSuggestion: true,
      };
    }

    if (
      promptLower.includes('search') ||
      promptLower.includes('find') ||
      promptLower.includes('high') ||
      promptLower.includes('urgent') ||
      promptLower.includes('security') ||
      promptLower.includes('migration')
    ) {
      const keywords = promptLower
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !['find', 'search', 'tasks', 'projects', 'show', 'list'].includes(w));

      const matchedTasks = tasks.filter((t) =>
        keywords.some(
          (kw) =>
            t.title.toLowerCase().includes(kw) ||
            t.description.toLowerCase().includes(kw) ||
            t.priority.toLowerCase().includes(kw) ||
            t.status.toLowerCase().includes(kw),
        ),
      );

      const matchedProjects = projects.filter((p) =>
        keywords.some(
          (kw) =>
            p.name.toLowerCase().includes(kw) ||
            p.description.toLowerCase().includes(kw) ||
            p.tags.some((tag) => tag.toLowerCase().includes(kw)),
        ),
      );

      const sources: AiSourceReference[] = [
        ...matchedProjects.map((p) => ({
          id: p.id,
          type: 'project' as const,
          label: `${p.code}: ${p.name}`,
          detail: `Status: ${p.status} · ${p.progress}% complete`,
          verifiedFact: true,
        })),
        ...matchedTasks.map((t) => ({
          id: t.id,
          type: 'task' as const,
          label: `${t.id}: ${t.title}`,
          detail: `Priority: ${t.priority} · Status: ${t.status}`,
          verifiedFact: true,
        })),
      ];

      if (sources.length === 0) {
        return {
          text:
            `No projects or tasks in ${params.context.organizationName} matched "${params.prompt.trim()}". ` +
            `Try searching by priority ("urgent", "high"), status, or project domain ("migration", "RBAC").`,
          sources: [],
          explanation: 'Performed keyword search over authorized tenant records only.',
          isSuggestion: false,
        };
      }

      return {
        text:
          `Natural-Language Search Results (${sources.length} verified matches in ${params.context.organizationName}):\n` +
          sources.map((s) => `• ${s.label} — ${s.detail}`).join('\n'),
        sources,
        explanation: `Filtered ${projects.length} projects and ${tasks.length} tasks authorized for your session.`,
        isSuggestion: false,
      };
    }

    // Default: Project & workload summary
    const sources: AiSourceReference[] = [
      ...projects.slice(0, 3).map((p) => ({
        id: p.id,
        type: 'project' as const,
        label: `${p.code}: ${p.name}`,
        detail: `${p.status} · ${p.progress}% (${p.completedMilestones}/${p.milestoneCount} milestones)`,
        verifiedFact: true,
      })),
      ...tasks.slice(0, 2).map((t) => ({
        id: t.id,
        type: 'task' as const,
        label: `${t.id}: ${t.title}`,
        detail: `${t.status} · ${t.priority} priority`,
        verifiedFact: true,
      })),
    ];

    const completedTasks = tasks.filter((t) => t.status === 'done').length;
    const overdueTasks = tasks.filter((t) => t.isOverdue && t.status !== 'done').length;

    return {
      text:
        `Workspace Summary for ${params.context.organizationName} (${params.context.userName}):\n` +
        `• Verified Records: ${projects.length} projects in scope and ${tasks.length} visible tasks (${completedTasks} done, ${overdueTasks} overdue).\n` +
        `• Active Focus: ${projects[0]?.name ?? 'Current Sprint'} is at ${projects[0]?.progress ?? 0}% completion.\n` +
        `• AI Recommendation (Suggestion): Review ${overdueTasks > 0 ? 'overdue tasks first' : 'upcoming milestone checkpoints'} and keep task statuses updated.`,
      sources,
      explanation: `Grounded in ${projects.length} projects and ${tasks.length} tasks visible to ${params.context.role}.`,
      isSuggestion: true,
    };
  }
}

export const aiService: AiServiceProvider = new MockAiProvider();
