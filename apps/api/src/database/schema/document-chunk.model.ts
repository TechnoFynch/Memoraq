import { Document } from '@/database/schema/document.model.js';
import { User } from '@/database/schema/user.model.js';
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

export const DocumentChunk = pgTable(
  'document_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    documentId: uuid('document_id')
      .notNull()
      .references(() => Document.id, { onDelete: 'cascade' }),

    userId: uuid('user_id')
      .notNull()
      .references(() => User.id, { onDelete: 'cascade' }),

    chunkIndex: integer('chunk_index').notNull(),

    content: text('content').notNull(),

    headingPath: text('heading_path'),

    tokenCount: integer('token_count').notNull(),

    embedding: vector('embedding', { dimensions: 768 }).notNull(),

    metadata: jsonb('metadata').$type<Record<string, unknown>>(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('document_chunks_document_id_idx').on(table.documentId),
    index('document_chunks_user_id_idx').on(table.userId),
    index('document_chunks_embedding_hnsw_idx').using(
      'hnsw',
      table.embedding.op('vector_cosine_ops'),
    ),
    unique('document_chunks_document_id_chunk_index_unique').on(
      table.documentId,
      table.chunkIndex,
    ),
  ],
);
