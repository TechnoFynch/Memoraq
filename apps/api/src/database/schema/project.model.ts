import { pgTable, uuid, varchar, timestamp, index, text } from 'drizzle-orm/pg-core';

import { User } from './user.model.js';

export const Project = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),

    userId: uuid('user_id')
      .notNull()
      .references(() => User.id, { onDelete: 'cascade' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('projects_user_id_idx').on(table.userId)],
);
