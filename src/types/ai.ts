import type { UserRole } from './auth';

export type AiSourceType = 'project' | 'task' | 'organization' | 'workflow';

export interface AiSourceReference {
  id: string;
  type: AiSourceType;
  label: string;
  detail: string;
  verifiedFact: boolean;
}

export type AiFeedbackRating = 'helpful' | 'not_helpful';

export interface AiMessageFeedback {
  rating?: AiFeedbackRating;
  comment?: string;
  submittedAt?: string;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  isStreaming?: boolean;
  isCancelled?: boolean;
  isError?: boolean;
  isSuggestion?: boolean;
  sources?: AiSourceReference[];
  explanation?: string;
  feedback?: AiMessageFeedback;
  correctedContent?: string;
  correctedAt?: string;
}

export interface AiConversation {
  id: string;
  title: string;
  organizationId: string;
  userRole: UserRole;
  createdAt: string;
  updatedAt: string;
  messages: AiMessage[];
}

export interface AiRequestContext {
  userId: string;
  userName: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
  activeRoute: string;
}

export interface AiStreamChunk {
  delta: string;
  done: boolean;
  sources?: AiSourceReference[];
  explanation?: string;
  isSuggestion?: boolean;
}

export interface AiFormAssistRequest {
  formType: 'project' | 'task';
  titleHint: string;
  context: AiRequestContext;
}

export interface AiFormAssistSuggestion {
  description: string;
  recommendedPriority?: 'low' | 'medium' | 'high' | 'urgent';
  recommendedTags?: string[];
  explanation: string;
  sources: AiSourceReference[];
}
