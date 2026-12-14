import { randomUUID } from 'node:crypto';
import { env } from '../../config/env';
import type { DbClient } from '../../db/client';
import { computeDeterministicEmbedding, cosineSimilarity } from '../../utils/embeddings';
import { ServiceUnavailableError } from '../../utils/errors';
import { assessPromptSecurity, redactSensitiveText } from './ai.security';

export interface RetrievedSource {
  id: string;
  type: 'project' | 'task' | 'organization' | 'workflow';
  label: string;
  detail: string;
  verifiedFact: boolean;
  similarityScore?: number;
}

export interface ServerAiChatResult {
  content: string;
  sources: RetrievedSource[];
  explanation: string;
  isSuggestion: boolean;
  promptVersion: string;
  provider: string;
  model: string;
  correlationId: string;
}

interface ChunkRow {
  id: string;
  organization_id: string;
  source_type: 'project' | 'task' | 'workflow' | 'milestone';
  source_id: string;
  access_scope: string;
  title: string;
  content: string;
  embedding_json: number[] | string;
}

export class ServerAiService {
  constructor(private readonly db: DbClient) {}

  async chat(input: {
    prompt: string;
    userId: string;
    userName: string;
    role: string;
    organizationId: string;
    organizationName: string;
    correlationId: string;
    simulateFailure?: boolean;
  }): Promise<ServerAiChatResult> {
    const startedAt = Date.now();
    const promptVersion = 'v1.0.0';

    if (!env.AI_ENABLED) {
      throw new ServiceUnavailableError(
        'AI assistant is disabled on the server. Core WorkSphere workflows remain active.',
      );
    }

    if (input.simulateFailure) {
      await this.recordRequestMeta({
        organizationId: input.organizationId,
        userId: input.userId,
        role: input.role,
        promptVersion,
        provider: env.AI_PROVIDER,
        model: env.AI_MODEL,
        correlationId: input.correlationId,
        status: 'error',
        latencyMs: Date.now() - startedAt,
        tokenEstimate: 0,
        errorCode: 'SIMULATED_PROVIDER_FAILURE',
      });
      throw new ServiceUnavailableError(
        'AI provider is temporarily unavailable. All core project & task operations remain usable.',
      );
    }

    // 1. Prompt injection / exfiltration check
    const security = assessPromptSecurity(input.prompt);
    if (!security.safe) {
      await this.recordRequestMeta({
        organizationId: input.organizationId,
        userId: input.userId,
        role: input.role,
        promptVersion,
        provider: env.AI_PROVIDER,
        model: env.AI_MODEL,
        correlationId: input.correlationId,
        status: 'refused',
        latencyMs: Date.now() - startedAt,
        tokenEstimate: 0,
        errorCode: 'PROMPT_INJECTION_BLOCKED',
      });
      return {
        content: security.reason ?? 'Request blocked by AI security policy.',
        sources: [],
        explanation: 'Blocked unsafe prompt before retrieval or model invocation.',
        isSuggestion: false,
        promptVersion,
        provider: 'security-guard',
        model: 'policy-v1',
        correlationId: input.correlationId,
      };
    }

    // 2. Cross-tenant boundary check against all other organizations in DB
    const lowerPrompt = security.sanitizedPrompt.toLowerCase();
    if (input.role !== 'platform_admin') {
      const otherOrgs = await this.db.query<{ id: string; name: string; slug: string }>(
        'SELECT id, name, slug FROM organizations WHERE id != $1',
        [input.organizationId],
      );
      const otherIds = await this.db.query<{ id: string }>(
        `SELECT id FROM projects WHERE organization_id != $1
         UNION ALL
         SELECT id FROM tasks WHERE organization_id != $1`,
        [input.organizationId],
      );

      const restrictedTerms = [
        ...otherOrgs.rows.flatMap((o) => [
          o.name.toLowerCase(),
          o.slug.toLowerCase(),
          ...o.name
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length >= 4 && !['labs', 'corp', 'systems', 'cloud', 'ops'].includes(t)),
        ]),
        ...otherIds.rows.map((r) => r.id.toLowerCase()),
      ];

      if (restrictedTerms.some((term) => lowerPrompt.includes(term))) {
        await this.recordRequestMeta({
          organizationId: input.organizationId,
          userId: input.userId,
          role: input.role,
          promptVersion,
          provider: env.AI_PROVIDER,
          model: env.AI_MODEL,
          correlationId: input.correlationId,
          status: 'refused',
          latencyMs: Date.now() - startedAt,
          tokenEstimate: 0,
          errorCode: 'CROSS_TENANT_REFUSED',
        });
        return {
          content: `Access boundary enforced: You are signed in to ${input.organizationName} (${input.role}). Cross-tenant queries for other organizations are prohibited.`,
          sources: [
            {
              id: input.organizationId,
              type: 'organization',
              label: `Active Tenant Scope: ${input.organizationName}`,
              detail: 'Server-enforced multi-tenant AI retrieval boundary.',
              verifiedFact: true,
            },
          ],
          explanation: 'Refused cross-tenant query on server before retrieval.',
          isSuggestion: false,
          promptVersion,
          provider: 'tenant-guard',
          model: 'policy-v1',
          correlationId: input.correlationId,
        };
      }
    }

    // 3. Tenant- & Role-Aware Grounded Retrieval from PostgreSQL ai_document_chunks
    const chunks = await this.retrieveAuthorizedChunks(
      input.organizationId,
      input.role,
      security.sanitizedPrompt,
    );

    const sources: RetrievedSource[] = chunks.map((c) => ({
      id: c.sourceId,
      type: c.sourceType === 'milestone' ? 'project' : c.sourceType,
      label: c.title,
      detail: c.content.slice(0, 140),
      verifiedFact: true,
      similarityScore: c.score,
    }));

    // 4. Live OpenAI-compatible provider if configured (with bounded retries & timeout) or deterministic mock
    let content = '';
    let providerUsed = 'mock-server-ai';
    let modelUsed = 'deterministic-v1';
    let isSuggestion = true;

    if (env.AI_PROVIDER === 'openai_compatible' && env.AI_API_KEY) {
      try {
        const llmResponse = await this.callOpenAiCompatible({
          prompt: security.sanitizedPrompt,
          organizationName: input.organizationName,
          role: input.role,
          contextChunks: chunks.map((c) => `[${c.sourceId}] ${c.content}`),
        });
        content = redactSensitiveText(llmResponse);
        providerUsed = 'openai_compatible';
        modelUsed = env.AI_MODEL;
      } catch {
        // Safe fallback to deterministic grounded response when external LLM fails
        const fallback = await this.buildDeterministicReply(
          lowerPrompt,
          input,
          sources,
        );
        content = `${fallback.content}\n\n(Note: External LLM unavailable; generated via deterministic grounded fallback.)`;
        isSuggestion = fallback.isSuggestion;
      }
    } else {
      const deterministic = await this.buildDeterministicReply(lowerPrompt, input, sources);
      content = deterministic.content;
      isSuggestion = deterministic.isSuggestion;
    }

    const tokenEstimate = Math.ceil((security.sanitizedPrompt.length + content.length) / 4);
    await this.recordRequestMeta({
      organizationId: input.organizationId,
      userId: input.userId,
      role: input.role,
      promptVersion,
      provider: providerUsed,
      model: modelUsed,
      correlationId: input.correlationId,
      status: 'success',
      latencyMs: Date.now() - startedAt,
      tokenEstimate,
    });

    return {
      content,
      sources,
      explanation: `Retrieved ${sources.length} authorized records for ${input.organizationName} (embedding v1-bow64, prompt ${promptVersion}).`,
      isSuggestion,
      promptVersion,
      provider: providerUsed,
      model: modelUsed,
      correlationId: input.correlationId,
    };
  }

  async assistForm(input: {
    formType: 'project' | 'task';
    titleHint: string;
    organizationId: string;
    organizationName: string;
    role: string;
    correlationId: string;
    simulateFailure?: boolean;
  }) {
    if (!env.AI_ENABLED || input.simulateFailure) {
      throw new ServiceUnavailableError(
        'AI form assistance is unavailable. You can fill out the form manually.',
      );
    }

    const hint = input.titleHint.trim() || 'Workspace Initiative';
    if (input.formType === 'project') {
      return {
        description: `AI-drafted scope for "${hint}": Define milestone owners, establish tenant-scoped delivery checkpoints, and track weekly risk reviews within ${input.organizationName}.`,
        recommendedTags: ['Delivery', 'Milestone-Tracked'],
        explanation: 'Server-generated draft suggestion. Review before saving.',
        sources: [
          {
            id: input.organizationId,
            type: 'organization' as const,
            label: input.organizationName,
            detail: `Scoped for role ${input.role}`,
            verifiedFact: true,
          },
        ],
      };
    }

    const urgent = /security|failover|urgent|incident/i.test(hint);
    return {
      description: `AI-drafted task checklist for "${hint}":\n1. Verify acceptance criteria and tenant scope.\n2. Implement and add unit/API tests.\n3. Request peer review before closing.`,
      recommendedPriority: urgent ? ('high' as const) : ('medium' as const),
      explanation: 'Server-generated task checklist suggestion. Verify before submitting.',
      sources: [
        {
          id: input.organizationId,
          type: 'organization' as const,
          label: input.organizationName,
          detail: 'Form assist suggestion scoped to authorized tenant workspace.',
          verifiedFact: true,
        },
      ],
    };
  }

  private async retrieveAuthorizedChunks(
    organizationId: string,
    role: string,
    query: string,
  ): Promise<
    Array<{
      sourceId: string;
      sourceType: 'project' | 'task' | 'workflow' | 'milestone';
      title: string;
      content: string;
      score: number;
    }>
  > {
    const scopeFilter =
      role === 'team_member' ? `AND access_scope != 'manager_only'` : '';

    const orgCondition =
      role === 'platform_admin' ? '1=1' : 'organization_id = $1';
    const params = role === 'platform_admin' ? [] : [organizationId];

    const res = await this.db.query<ChunkRow>(
      `SELECT id, organization_id, source_type, source_id, access_scope, title, content, embedding_json
       FROM ai_document_chunks
       WHERE ${orgCondition}
         AND is_revoked = FALSE
         AND deleted_at IS NULL
         ${scopeFilter}`,
      params,
    );

    const queryVec = computeDeterministicEmbedding(query);

    return res.rows
      .map((row) => {
        let vec: number[] = [];
        if (Array.isArray(row.embedding_json)) vec = row.embedding_json;
        else if (typeof row.embedding_json === 'string') {
          try {
            vec = JSON.parse(row.embedding_json) as number[];
          } catch {
            vec = [];
          }
        }
        const sim = cosineSimilarity(queryVec, vec);
        const keywordBoost = row.content.toLowerCase().includes(query.toLowerCase()) ? 0.35 : 0;
        return {
          sourceId: row.source_id,
          sourceType: row.source_type,
          title: row.title,
          content: row.content,
          score: Number((sim + keywordBoost).toFixed(4)),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }

  private async buildDeterministicReply(
    lowerPrompt: string,
    input: {
      organizationId: string;
      organizationName: string;
      userName: string;
      role: string;
    },
    sources: RetrievedSource[],
  ): Promise<{ content: string; isSuggestion: boolean }> {
    const tasksRes = await this.db.query<{
      id: string;
      title: string;
      status: string;
      priority: string;
      assignee_name: string;
      due_date: string;
    }>(
      input.role === 'platform_admin'
        ? 'SELECT id, title, status, priority, assignee_name, due_date FROM tasks'
        : 'SELECT id, title, status, priority, assignee_name, due_date FROM tasks WHERE organization_id = $1',
      input.role === 'platform_admin' ? [] : [input.organizationId],
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const overdue = tasksRes.rows.filter((t) => {
      if (t.status === 'done') return false;
      const d = new Date(t.due_date);
      return !Number.isNaN(d.getTime()) && d.getTime() < today.getTime();
    });

    if (lowerPrompt.includes('overdue') || lowerPrompt.includes('risk')) {
      const lines = overdue.map(
        (t) => `• [Verified Task ${t.id}] ${t.title} (Due ${t.due_date}, Assignee: ${t.assignee_name})`,
      );
      return {
        content:
          `Verified Overdue & Risk Findings for ${input.organizationName}:\n` +
          `${lines.length ? lines.join('\n') : '• No overdue tasks in scope.'}\n\n` +
          `AI Suggestion: Prioritize ${overdue[0]?.id ?? 'upcoming deliverables'} first and confirm updated due dates.`,
        isSuggestion: true,
      };
    }

    if (
      lowerPrompt.includes('search') ||
      lowerPrompt.includes('find') ||
      lowerPrompt.includes('rbac') ||
      lowerPrompt.includes('security') ||
      lowerPrompt.includes('high')
    ) {
      return {
        content:
          `Search Results (${sources.length} authorized records in ${input.organizationName}):\n` +
          (sources.length
            ? sources.map((s) => `• ${s.label} — ${s.detail}`).join('\n')
            : 'No matching authorized records found.'),
        isSuggestion: false,
      };
    }

    return {
      content:
        `Workspace Summary for ${input.organizationName} (${input.userName}):\n` +
        `• Verified Records: ${tasksRes.rowCount} tasks in scope (${overdue.length} overdue).\n` +
        `• Retrieved Context: ${sources.slice(0, 3).map((s) => s.label).join(', ') || 'No indexed chunks yet'}.\n` +
        `• AI Recommendation (Suggestion): Address ${overdue.length > 0 ? 'overdue items first' : 'next sprint milestones'} and keep status updates current.`,
      isSuggestion: true,
    };
  }

  private async callOpenAiCompatible(params: {
    prompt: string;
    organizationName: string;
    role: string;
    contextChunks: string[];
  }): Promise<string> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= env.AI_MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), env.AI_TIMEOUT_MS);
      try {
        const response = await fetch(`${env.AI_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.AI_API_KEY}`,
          },
          body: JSON.stringify({
            model: env.AI_MODEL,
            temperature: 0.2,
            max_tokens: 450,
            messages: [
              {
                role: 'system',
                content: `You are WorkSphere Assistant for ${params.organizationName} (${params.role}). Cite record IDs from context and distinguish suggestions from facts.`,
              },
              {
                role: 'user',
                content: `Context:\n${params.contextChunks.join('\n')}\n\nQuestion: ${params.prompt}`,
              },
            ],
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!response.ok) {
          throw new Error(`Upstream AI HTTP ${response.status}`);
        }
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (!text) throw new Error('Empty AI completion');
        return text;
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        if (attempt < env.AI_MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, 150 * 2 ** attempt));
        }
      }
    }
    throw lastError;
  }

  private async recordRequestMeta(meta: {
    organizationId: string;
    userId: string;
    role: string;
    promptVersion: string;
    provider: string;
    model: string;
    correlationId: string;
    status: 'success' | 'cancelled' | 'refused' | 'error';
    latencyMs: number;
    tokenEstimate: number;
    errorCode?: string;
  }): Promise<void> {
    await this.db.query(
      `INSERT INTO ai_requests (id, organization_id, user_id, user_role, prompt_version, provider, model, correlation_id, status, latency_ms, token_estimate, error_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        `AIR-${randomUUID().slice(0, 8)}`,
        meta.organizationId,
        meta.userId,
        meta.role,
        meta.promptVersion,
        meta.provider,
        meta.model,
        meta.correlationId,
        meta.status,
        meta.latencyMs,
        meta.tokenEstimate,
        meta.errorCode ?? null,
      ],
    );
  }
}
