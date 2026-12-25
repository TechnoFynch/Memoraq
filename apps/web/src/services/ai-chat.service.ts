import { apiRequest } from '@/lib/api-client';
import {
  ChatConversation,
  ChatMessage,
  ConversationWithMessages,
} from '@/types';

interface SendMessageResult {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  sourceChunkIds: string[];
}

export interface ChatMessageJob {
  jobId: string;
  status: 'waiting' | 'active' | 'completed' | 'failed' | 'delayed' | 'unknown';
  progress?: { stage?: string; percent?: number } | number;
  result?: SendMessageResult;
  error?: string;
  query?: string;
}

export const aiChatService = {
  async listConversations(projectId: string): Promise<ChatConversation[]> {
    const response = await apiRequest<{ conversations: ChatConversation[] }>(
      `/projects/${projectId}/conversations`,
      { method: 'GET' },
    );
    return response.data?.conversations ?? [];
  },

  async createConversation(projectId: string): Promise<ChatConversation> {
    const response = await apiRequest<{ conversation: ChatConversation }>(
      `/projects/${projectId}/conversations`,
      { method: 'POST' },
    );
    if (!response.data?.conversation) {
      throw new Error('The server did not return the new conversation.');
    }
    return response.data.conversation;
  },

  async getConversation(
    conversationId: string,
  ): Promise<ConversationWithMessages | null> {
    const response = await apiRequest<{
      conversation: ConversationWithMessages | null;
    }>(`/conversations/${conversationId}`, { method: 'GET' });
    return response.data?.conversation ?? null;
  },

  async sendMessage(
    conversationId: string,
    query: string,
    documentIds: string[] = [],
  ): Promise<{ jobId: string }> {
    const response = await apiRequest<{ jobId: string }>(
      `/conversations/${conversationId}/messages`,
      { method: 'POST', body: { query, documentIds } },
    );
    if (!response.data?.jobId) {
      throw new Error('The server did not return the chat job.');
    }
    return response.data;
  },

  async getMessageJob(conversationId: string, jobId: string): Promise<ChatMessageJob> {
    const response = await apiRequest<ChatMessageJob>(
      `/conversations/${conversationId}/jobs/${jobId}`,
      { method: 'GET' },
    );
    if (!response.data) throw new Error('The server did not return the job status.');
    return response.data;
  },

  async getRecoverableMessageJob(conversationId: string): Promise<ChatMessageJob | null> {
    const response = await apiRequest<{ job?: ChatMessageJob | null; jobId?: string; status?: ChatMessageJob['status']; progress?: ChatMessageJob['progress']; result?: ChatMessageJob['result']; error?: string; query?: string }>(
      `/conversations/${conversationId}/jobs/recoverable`,
      { method: 'GET' },
    );
    if (response.data?.jobId) {
      const { jobId, status, progress, result, error, query } = response.data;
      return { jobId, status: status ?? 'unknown', progress, result, error, query };
    }
    return response.data?.job ?? null;
  },

  async cancelMessageJob(conversationId: string, jobId: string): Promise<void> {
    await apiRequest(`/conversations/${conversationId}/jobs/${jobId}/cancel`, { method: 'POST' });
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await apiRequest(`/conversations/${conversationId}`, { method: 'DELETE' });
  },
};
