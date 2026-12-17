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
  ): Promise<SendMessageResult> {
    const response = await apiRequest<SendMessageResult>(
      `/conversations/${conversationId}/messages`,
      { method: 'POST', body: { query } },
    );
    if (!response.data?.assistantMessage || !response.data.userMessage) {
      throw new Error('The server did not return the chat response.');
    }
    return response.data;
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await apiRequest(`/conversations/${conversationId}`, { method: 'DELETE' });
  },
};
