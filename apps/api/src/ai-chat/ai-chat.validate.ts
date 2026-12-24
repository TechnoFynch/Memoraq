import {
  ConversationMessage,
  conversationMessageRoleEnum,
} from '@/database/schema/conversation-message.model.js';
import { Conversation } from '@/database/schema/conversation.model.js';
import z from 'zod';

export type TConversation = typeof Conversation.$inferSelect;

export type TMessages = typeof ConversationMessage.$inferSelect;

export type TRetrievedChunks = {
  id: string;
  chunkIndex: number;
  documentId: string;
  headingPath: string | null;
  content: string;
  distance: number;
};

export type TContext = {
  summary: string;
  chunks: Pick<TRetrievedChunks, 'id' | 'headingPath' | 'content'>[];
  history: Pick<TMessages, 'role' | 'content'>[];
  question: string;
  sourceScoped?: boolean;
};

export const UserQuerySchema = z.object({
  query: z.string().min(1).max(1000),
  documentIds: z.array(z.uuid()).max(200).optional(),
});
