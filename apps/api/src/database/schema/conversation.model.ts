// apps/api/src/database/schema/conversation.model.ts
import {
  integer,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { Project } from '@/database/schema/project.model.js';
import { User } from '@/database/schema/user.model.js';

export const Conversation = pgTable(
  'conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    userId: uuid('user_id')
      .notNull()
      .references(() => User.id, { onDelete: 'cascade' }),

    projectId: uuid('project_id')
      .notNull()
      .references(() => Project.id, { onDelete: 'cascade' }),

    summary: text('summary'),

    messageCount: integer('message_count').default(0).notNull(),

    // Messages already folded into `summary`; prevents double-summarizing on retry
    summarizedThroughMessageCount: integer('summarized_through_message_count')
      .default(0)
      .notNull(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('conversations_user_project_idx').on(table.userId, table.projectId),
  ],
);
