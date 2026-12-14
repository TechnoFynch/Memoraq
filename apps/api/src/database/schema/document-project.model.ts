import { pgTable, uuid, primaryKey, index } from 'drizzle-orm/pg-core';

import { Document } from './document.model.js';
import { Project } from './project.model.js';

export const DocumentProject = pgTable(
  'document_projects',
  {
    documentId: uuid('document_id')
      .notNull()
      .references(() => Document.id, { onDelete: 'cascade' }),

    projectId: uuid('project_id')
      .notNull()
      .references(() => Project.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({
      columns: [table.documentId, table.projectId],
    }),

    index('document_projects_project_id_idx').on(table.projectId),
  ],
);
