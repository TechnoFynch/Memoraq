import {
  pgEnum,
  pgTable,
  uuid,
  integer,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { Document } from './document.model.js';

export enum DocumentProcessingStage {
  PENDING = 'pending',
  PARSING = 'parsing',
  CHUNKING = 'chunking',
  EMBEDDING = 'embedding',
  COMPLETED = 'completed',
}

export const documentProcessingStageEnum = pgEnum('document_processing_stage', [
  DocumentProcessingStage.PENDING,
  DocumentProcessingStage.PARSING,
  DocumentProcessingStage.CHUNKING,
  DocumentProcessingStage.EMBEDDING,
  DocumentProcessingStage.COMPLETED,
]);

export const DocumentProgress = pgTable(
  'document_progress',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    documentId: uuid('document_id')
      .notNull()
      .references(() => Document.id, { onDelete: 'cascade' }),

    processingStage: documentProcessingStageEnum('processing_stage')
      .default(DocumentProcessingStage.PENDING)
      .notNull(),

    totalChunks: integer('total_chunks').default(0).notNull(),

    processedChunks: integer('processed_chunks').default(0).notNull(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('document_progress_document_id_unique').on(table.documentId),
  ],
);
