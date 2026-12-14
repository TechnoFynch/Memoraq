import {
  pgEnum,
  pgTable,
  uuid,
  varchar,
  bigint,
  timestamp,
  text,
  index,
  unique,
} from 'drizzle-orm/pg-core';
import { User } from '@/database/schema/user.model.js';

export enum DocumentStatus {
  UPLOADED = 'uploaded',
  QUEUED = 'queued',
  PROCESSING = 'processing',
  PARSED = 'parsed',
  PROCESSED = 'processed',
  FAILED = 'failed',
}

export const documentStatusEnum = pgEnum(
  'document_status',
  Object.values(DocumentStatus) as [string, ...string[]],
);

export const Document = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    userId: uuid('user_id')
      .notNull()
      .references(() => User.id, { onDelete: 'cascade' }),

    name: varchar('name', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    size: bigint('size', { mode: 'number' }).notNull(),

    storageKey: varchar('storage_key', { length: 1024 }).notNull(),

    status: documentStatusEnum('status')
      .default(DocumentStatus.UPLOADED)
      .notNull(),

    errorMessage: text('error_message'),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),

    processedAt: timestamp('processed_at', { withTimezone: true }),

    doclingTaskId: varchar('docling_task_id', { length: 255 }),
    processedStorageKey: varchar('processed_storage_key', { length: 1024 }),

    contentHash: varchar('content_hash', { length: 64 }).notNull(),
  },
  (table) => [
    index('documents_user_id_idx').on(table.userId),
    index('documents_status_idx').on(table.status),
    unique('user_id_content_hash').on(table.userId, table.contentHash),
  ],
);
