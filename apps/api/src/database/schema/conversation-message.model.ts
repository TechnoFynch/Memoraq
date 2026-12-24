// apps/api/src/database/schema/conversation-message.model.ts
import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  jsonb,
} from 'drizzle-orm/pg-core';
import { Conversation } from '@/database/schema/conversation.model.js';
import { Document } from '@/database/schema/document.model.js';

export enum ConversationMessageRole {
  USER = 'user',
  ASSISTANT = 'assistant',
}

export const conversationMessageRoleEnum = pgEnum('conversation_message_role', [
  ConversationMessageRole.USER,
  ConversationMessageRole.ASSISTANT,
]);

export const ConversationMessage = pgTable(
  'conversation_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => Conversation.id, { onDelete: 'cascade' }),

    role: conversationMessageRoleEnum('role').notNull(),

    content: text('content').notNull(),

    // Chunk IDs used to produce an assistant answer; null for user messages
    sourceChunkIds: jsonb('source_chunk_ids').$type<string[]>(),

    generatedDocumentId: uuid('generated_document_id').references(() => Document.id, { onDelete: 'set null' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('conversation_messages_conversation_created_idx').on(
      table.conversationId,
      table.createdAt,
    ),
  ],
);
