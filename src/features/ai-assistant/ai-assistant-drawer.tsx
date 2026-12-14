'use client';

import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Edit3,
  History,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { APP_CONFIG } from '@/config/app';
import { cn } from '@/lib/utils';
import { useAiAssistant } from '@/providers/ai-provider';
import { useAuth } from '@/providers/auth-provider';
import { workspaceApi } from '@/services/workspace/workspace-api';
import type { AiMessage } from '@/types/ai';

const QUICK_PROMPTS = [
  'What tasks are overdue right now?',
  'Summarize active project health',
  'Search high priority RBAC tasks',
];

export function AiAssistantDrawer() {
  const pathname = usePathname();
  const { user } = useAuth();
  const {
    isEnabled,
    setEnabled,
    isOpen,
    setOpen,
    simulateOutage,
    setSimulateOutage,
    isStreaming,
    conversations,
    activeConversation,
    selectConversation,
    startNewConversation,
    sendMessage,
    cancelActiveRequest,
    submitFeedback,
    correctMessage,
  } = useAiAssistant();

  const [promptInput, setPromptInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [proposalNotice, setProposalNotice] = useState<string | null>(null);
  const [proposalBusy, setProposalBusy] = useState(false);
  const isApiMode = APP_CONFIG.dataAdapterMode === 'api';
  const canApproveProposals =
    user?.role === 'organization_owner' || user?.role === 'project_manager';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setOpen]);

  if (!isEnabled || !isOpen || !user) {
    return null;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!promptInput.trim() || isStreaming) return;
    const nextPrompt = promptInput;
    setPromptInput('');
    await sendMessage(nextPrompt, pathname);
  };

  return (
    <aside
      aria-label="WorkSphere AI Assistant"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                WorkSphere AI Assistant
              </h2>
              <Badge tone="brand">{isApiMode ? 'Server AI' : 'Mock AI'}</Badge>
            </div>
            <p className="text-xs text-slate-500">
              Scoped to {user.organizationName} ({user.role.replace('_', ' ')})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowHistory((prev) => !prev)}
            aria-label="Toggle conversation history"
            title="Conversation history"
          >
            <History className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={startNewConversation}
            aria-label="New AI conversation"
            title="New conversation"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setOpen(false)}
            aria-label="Close AI assistant"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Controls & Safety Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs">
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-600">
          <input
            type="checkbox"
            checked={simulateOutage}
            onChange={(e) => setSimulateOutage(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          Simulate provider failure
        </label>

        <button
          type="button"
          onClick={() => setEnabled(false)}
          className="font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
        >
          Disable AI feature
        </button>
      </div>

      {/* Conversation History Drawer */}
      {showHistory && (
        <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Conversation History ({conversations.length})
            </span>
          </div>
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-500">No previous threads in this session.</p>
          ) : (
            <ul className="max-h-36 space-y-1 overflow-y-auto">
              {conversations.map((conv) => (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => {
                      selectConversation(conv.id);
                      setShowHistory(false);
                    }}
                    className={cn(
                      'w-full rounded-md px-2.5 py-1.5 text-left text-xs transition-colors',
                      conv.id === activeConversation?.id
                        ? 'bg-indigo-100 font-medium text-indigo-900'
                        : 'text-slate-700 hover:bg-slate-200/70',
                    )}
                  >
                    {conv.title} ({conv.messages.length} msgs)
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {(!activeConversation || activeConversation.messages.length === 0) && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 text-indigo-600" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-slate-600">
                Ask about overdue tasks, search projects in natural language, or summarize delivery status. Answers distinguish{' '}
                <span className="font-semibold text-slate-800">verified project records</span> from{' '}
                <span className="font-semibold text-slate-800">AI-generated suggestions</span>.
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => sendMessage(suggestion, pathname)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeConversation?.messages.map((message) => (
          <AiMessageBubble
            key={message.id}
            message={message}
            onFeedback={submitFeedback}
            onCorrect={correctMessage}
          />
        ))}

        {isApiMode && user.role !== 'platform_admin' && (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-indigo-950">
                Human-Approved Agent Action
              </span>
              <Badge tone="warning">Approval Gate</Badge>
            </div>
            <p className="text-indigo-900/80">
              Propose a follow-up task for overdue remediation. Consequential writes require Manager/Owner approval.
            </p>
            {proposalNotice && (
              <p role="status" className="rounded bg-white px-2.5 py-1.5 text-emerald-700 border border-emerald-200">
                {proposalNotice}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={proposalBusy}
                onClick={async () => {
                  setProposalBusy(true);
                  setProposalNotice(null);
                  try {
                    const created = await workspaceApi.createAiProposal({
                      actionType: 'create_task_proposal',
                      idempotencyKey: `ui-prop-${Date.now()}`,
                      payload: {
                        projectId: 'PRJ-101',
                        title: 'AI Follow-up: Triage overdue deliverables',
                        description: 'Created via WorkSphere AI proposal with human approval gate.',
                        priority: 'high',
                      },
                    });
                    if (canApproveProposals) {
                      const approved = await workspaceApi.approveAiProposal(created.proposal.id);
                      setProposalNotice(
                        `Approved & executed (${created.proposal.id} -> ${String(approved.result.createdTaskId ?? 'done')}).`,
                      );
                    } else {
                      setProposalNotice(
                        `Proposal ${created.proposal.id} queued for Manager/Owner approval.`,
                      );
                    }
                  } catch (err) {
                    setProposalNotice(
                      err instanceof Error ? err.message : 'Unable to submit proposal.',
                    );
                  } finally {
                    setProposalBusy(false);
                  }
                }}
              >
                {canApproveProposals ? 'Propose & Approve Follow-up Task' : 'Submit Task Proposal'}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Input Footer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 bg-white px-4 py-3"
      >
        <div className="flex items-center gap-2">
          <Input
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder="Ask WorkSphere AI about your projects or tasks..."
            aria-label="AI prompt input"
            disabled={isStreaming}
          />
          {isStreaming ? (
            <Button
              type="button"
              variant="danger"
              onClick={cancelActiveRequest}
              aria-label="Stop generating"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={!promptInput.trim()}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Send
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">
          {isApiMode
            ? 'Server-side AI Gateway · Core workflows stay available if AI is disabled or offline.'
            : 'Deterministic mock AI · Core workflows stay available if AI is disabled or offline.'}
        </p>
      </form>
    </aside>
  );
}

function AiMessageBubble({
  message,
  onFeedback,
  onCorrect,
}: {
  message: AiMessage;
  onFeedback: (id: string, rating: 'helpful' | 'not_helpful') => void;
  onCorrect: (id: string, correctedText: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftCorrection, setDraftCorrection] = useState(
    message.correctedContent ?? message.content,
  );

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-indigo-600 px-3.5 py-2.5 text-sm text-white">
          {message.content}
        </div>
      </div>
    );
  }

  const displayedContent = message.correctedContent ?? message.content;

  return (
    <div
      className={cn(
        'rounded-xl border p-3.5 text-sm',
        message.isError
          ? 'border-rose-200 bg-rose-50 text-rose-900'
          : 'border-slate-200 bg-slate-50/70 text-slate-800',
      )}
    >
      {/* Metadata Badges */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-700">WorkSphere AI</span>
        {message.isStreaming && <Badge tone="info">Streaming...</Badge>}
        {message.isCancelled && <Badge tone="warning">Cancelled</Badge>}
        {message.isError && <Badge tone="danger">Provider Unavailable</Badge>}
        {!message.isError && !message.isStreaming && message.isSuggestion && (
          <Badge tone="warning">AI Suggestion — Verify Before Acting</Badge>
        )}
        {!message.isError && !message.isStreaming && !message.isSuggestion && (
          <Badge tone="success">Grounded Summary</Badge>
        )}
        {message.correctedContent && (
          <Badge tone="brand">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Corrected by user
          </Badge>
        )}
      </div>

      {/* Content or Correction Editor */}
      {isEditing ? (
        <div className="space-y-2">
          <Textarea
            value={draftCorrection}
            onChange={(e) => setDraftCorrection(e.target.value)}
            aria-label="Edit AI response correction"
            rows={4}
          />
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setIsEditing(false);
                setDraftCorrection(message.correctedContent ?? message.content);
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onCorrect(message.id, draftCorrection);
                setIsEditing(false);
              }}
            >
              Save Correction
            </Button>
          </div>
        </div>
      ) : (
        <div className="whitespace-pre-line text-sm leading-relaxed">
          {message.isError && (
            <div className="mb-1 flex items-center gap-1.5 font-medium text-rose-700">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              Safe Fallback Active
            </div>
          )}
          {displayedContent || (message.isStreaming ? 'Analyzing workspace records...' : '')}
        </div>
      )}

      {/* Source References & Explanation */}
      {message.sources && message.sources.length > 0 && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Sources & Data Used
          </div>
          {message.explanation && (
            <p className="mt-1 text-xs text-slate-500">{message.explanation}</p>
          )}
          <ul className="mt-2 space-y-1.5">
            {message.sources.map((source) => (
              <li
                key={`${source.type}-${source.id}`}
                className="flex items-start justify-between gap-2 rounded bg-slate-50 px-2 py-1.5 text-xs"
              >
                <div>
                  <p className="font-medium text-slate-800">{source.label}</p>
                  <p className="text-[11px] text-slate-500">{source.detail}</p>
                </div>
                <Badge tone={source.verifiedFact ? 'success' : 'warning'}>
                  {source.verifiedFact ? 'Verified Fact' : 'Derived'}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Feedback & Correction Controls */}
      {!message.isStreaming && !message.isError && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFeedback(message.id, 'helpful')}
              aria-label="Mark response helpful"
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
                message.feedback?.rating === 'helpful'
                  ? 'bg-emerald-100 font-medium text-emerald-800'
                  : 'text-slate-500 hover:bg-slate-200/70',
              )}
            >
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
              Helpful
            </button>
            <button
              type="button"
              onClick={() => onFeedback(message.id, 'not_helpful')}
              aria-label="Mark response not helpful"
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
                message.feedback?.rating === 'not_helpful'
                  ? 'bg-rose-100 font-medium text-rose-800'
                  : 'text-slate-500 hover:bg-slate-200/70',
              )}
            >
              <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
              Needs work
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setDraftCorrection(message.correctedContent ?? message.content);
              setIsEditing(true);
            }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            Correct answer
          </button>
        </div>
      )}
    </div>
  );
}
