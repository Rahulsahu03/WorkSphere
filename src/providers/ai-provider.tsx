'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { APP_CONFIG } from '@/config/app';
import { useAuth } from '@/providers/auth-provider';
import type { AiServiceProvider } from '@/services/ai/ai-adapter';
import { aiService as defaultAiService } from '@/services/ai/mock-ai-provider';
import type {
  AiConversation,
  AiFeedbackRating,
  AiFormAssistSuggestion,
  AiMessage,
} from '@/types/ai';

export interface AiAssistantContextValue {
  isEnabled: boolean;
  setEnabled: (enabled: boolean) => void;
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  simulateOutage: boolean;
  setSimulateOutage: (simulate: boolean) => void;
  isStreaming: boolean;
  conversations: AiConversation[];
  activeConversation: AiConversation | null;
  activeConversationId: string | null;
  selectConversation: (conversationId: string) => void;
  startNewConversation: () => void;
  sendMessage: (prompt: string, activeRoute?: string) => Promise<void>;
  cancelActiveRequest: () => void;
  submitFeedback: (messageId: string, rating: AiFeedbackRating, comment?: string) => void;
  correctMessage: (messageId: string, correctedContent: string) => void;
  assistForm: (
    formType: 'project' | 'task',
    titleHint: string,
    activeRoute?: string,
  ) => Promise<AiFormAssistSuggestion>;
}

const AiContext = createContext<AiAssistantContextValue | null>(null);

export function AiAssistantProvider({
  children,
  provider = defaultAiService,
  initialEnabled = APP_CONFIG.defaultAiEnabled,
}: {
  children: ReactNode;
  provider?: AiServiceProvider;
  initialEnabled?: boolean;
}) {
  const { user } = useAuth();
  const [isEnabled, setEnabled] = useState<boolean>(initialEnabled);
  const [isOpen, setOpen] = useState<boolean>(false);
  const [simulateOutage, setSimulateOutage] = useState<boolean>(false);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  // Close drawer and cancel active streams if AI is disabled or user/tenant changes
  useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setActiveConversationId(null);
  }, [user?.id, user?.organizationId, user?.role]);

  useEffect(() => {
    if (!isEnabled) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
      setOpen(false);
    }
  }, [isEnabled]);

  const scopedConversations = useMemo(() => {
    if (!user) return [];
    return conversations.filter(
      (c) => c.organizationId === user.organizationId && c.userRole === user.role,
    );
  }, [conversations, user]);

  const activeConversation = useMemo(() => {
    if (!scopedConversations.length) return null;
    return (
      scopedConversations.find((c) => c.id === activeConversationId) ??
      scopedConversations[0]
    );
  }, [scopedConversations, activeConversationId]);

  const startNewConversation = useCallback(() => {
    if (!user) return;
    const now = new Date().toISOString();
    const fresh: AiConversation = {
      id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'New Assistant Thread',
      organizationId: user.organizationId,
      userRole: user.role,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    setConversations((prev) => [fresh, ...prev]);
    setActiveConversationId(fresh.id);
  }, [user]);

  const selectConversation = useCallback((conversationId: string) => {
    setActiveConversationId(conversationId);
  }, []);

  const cancelActiveRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const sendMessage = useCallback(
    async (prompt: string, activeRoute = '/') => {
      const trimmed = prompt.trim();
      if (!trimmed || !user || !isEnabled || isStreaming) {
        return;
      }

      const now = new Date().toISOString();
      let targetConversationId = activeConversation?.id;

      if (!targetConversationId) {
        targetConversationId = `conv-${Date.now()}`;
        const created: AiConversation = {
          id: targetConversationId,
          title: trimmed.slice(0, 42),
          organizationId: user.organizationId,
          userRole: user.role,
          createdAt: now,
          updatedAt: now,
          messages: [],
        };
        setConversations((prev) => [created, ...prev]);
        setActiveConversationId(targetConversationId);
      }

      const userMessage: AiMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        createdAt: now,
      };

      const assistantMessageId = `msg-a-${Date.now() + 1}`;
      const placeholderAssistant: AiMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        createdAt: now,
        isStreaming: true,
      };

      const priorHistory = activeConversation?.messages ?? [];

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === targetConversationId
            ? {
                ...conv,
                title:
                  conv.messages.length === 0 ? trimmed.slice(0, 42) : conv.title,
                updatedAt: now,
                messages: [...conv.messages, userMessage, placeholderAssistant],
              }
            : conv,
        ),
      );

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      try {
        const stream = provider.streamChat({
          prompt: trimmed,
          context: {
            userId: user.id,
            userName: user.fullName,
            role: user.role,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            activeRoute,
          },
          history: priorHistory,
          signal: controller.signal,
          simulateFailure: simulateOutage,
        });

        for await (const chunk of stream) {
          setConversations((prev) =>
            prev.map((conv) =>
              conv.id === targetConversationId
                ? {
                    ...conv,
                    updatedAt: new Date().toISOString(),
                    messages: conv.messages.map((msg) =>
                      msg.id === assistantMessageId
                        ? {
                            ...msg,
                            content: msg.content + chunk.delta,
                            isStreaming: !chunk.done,
                            sources: chunk.sources ?? msg.sources,
                            explanation: chunk.explanation ?? msg.explanation,
                            isSuggestion:
                              chunk.isSuggestion !== undefined
                                ? chunk.isSuggestion
                                : msg.isSuggestion,
                          }
                        : msg,
                    ),
                  }
                : conv,
            ),
          );
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const safeMessage =
          err instanceof Error && err.message
            ? err.message
            : 'The AI assistant could not complete this request.';

        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === targetConversationId
              ? {
                  ...conv,
                  messages: conv.messages.map((msg) =>
                    msg.id === assistantMessageId
                      ? {
                          ...msg,
                          isStreaming: false,
                          isCancelled: isAbort,
                          isError: !isAbort,
                          content: isAbort
                            ? msg.content
                              ? `${msg.content}\n\n[Generation stopped by user]`
                              : 'Generation stopped by user.'
                            : safeMessage,
                        }
                      : msg,
                  ),
                }
              : conv,
          ),
        );
      } finally {
        abortControllerRef.current = null;
        if (isMountedRef.current) {
          setIsStreaming(false);
        }
      }
    },
    [
      user,
      isEnabled,
      isStreaming,
      activeConversation,
      provider,
      simulateOutage,
    ],
  );

  const submitFeedback = useCallback(
    (messageId: string, rating: AiFeedbackRating, comment?: string) => {
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          messages: conv.messages.map((msg) =>
            msg.id === messageId
              ? {
                  ...msg,
                  feedback: {
                    rating,
                    comment,
                    submittedAt: new Date().toISOString(),
                  },
                }
              : msg,
          ),
        })),
      );
    },
    [],
  );

  const correctMessage = useCallback(
    (messageId: string, correctedContent: string) => {
      const cleaned = correctedContent.trim();
      if (!cleaned) return;
      setConversations((prev) =>
        prev.map((conv) => ({
          ...conv,
          messages: conv.messages.map((msg) =>
            msg.id === messageId
              ? {
                  ...msg,
                  correctedContent: cleaned,
                  correctedAt: new Date().toISOString(),
                }
              : msg,
          ),
        })),
      );
    },
    [],
  );

  const assistForm = useCallback(
    async (
      formType: 'project' | 'task',
      titleHint: string,
      activeRoute = '/',
    ): Promise<AiFormAssistSuggestion> => {
      if (!user) {
        throw new Error('Authentication required for AI form assistance.');
      }
      if (!isEnabled) {
        throw new Error('AI assistant is currently disabled in workspace settings.');
      }
      return provider.assistForm(
        {
          formType,
          titleHint,
          context: {
            userId: user.id,
            userName: user.fullName,
            role: user.role,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            activeRoute,
          },
        },
        { simulateFailure: simulateOutage },
      );
    },
    [user, isEnabled, provider, simulateOutage],
  );

  const value = useMemo<AiAssistantContextValue>(
    () => ({
      isEnabled,
      setEnabled,
      isOpen,
      setOpen,
      simulateOutage,
      setSimulateOutage,
      isStreaming,
      conversations: scopedConversations,
      activeConversation,
      activeConversationId: activeConversation?.id ?? null,
      selectConversation,
      startNewConversation,
      sendMessage,
      cancelActiveRequest,
      submitFeedback,
      correctMessage,
      assistForm,
    }),
    [
      isEnabled,
      isOpen,
      simulateOutage,
      isStreaming,
      scopedConversations,
      activeConversation,
      selectConversation,
      startNewConversation,
      sendMessage,
      cancelActiveRequest,
      submitFeedback,
      correctMessage,
      assistForm,
    ],
  );

  return <AiContext.Provider value={value}>{children}</AiContext.Provider>;
}

export function useAiAssistant(): AiAssistantContextValue {
  const ctx = useContext(AiContext);
  if (!ctx) {
    throw new Error('useAiAssistant must be used inside AiAssistantProvider.');
  }
  return ctx;
}
