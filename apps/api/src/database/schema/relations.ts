// apps/api/src/database/schema/relations.ts
import { Conversation } from '@/database/schema/conversation.model.js';
import { ConversationMessage } from '@/database/schema/conversation-message.model.js';
import { DocumentChunk } from '@/database/schema/document-chunk.model.js';
import { DocumentProgress } from '@/database/schema/document-progress.model.js';
import { DocumentProject } from '@/database/schema/document-project.model.js';
import { Project } from '@/database/schema/project.model.js';
import { User } from '@/database/schema/user.model.js';
import { Document } from '@/database/schema/document.model.js';
import { defineRelations } from 'drizzle-orm';

export const relations = defineRelations(
  {
    users: User,
    projects: Project,
    documents: Document,
    documentChunks: DocumentChunk,
    documentProgress: DocumentProgress,
    documentProjects: DocumentProject,
    conversations: Conversation,
    conversationMessages: ConversationMessage,
  },
  (r) => ({
    // User relationships
    users: {
      projects: r.many.projects(),
      documents: r.many.documents(),
      conversations: r.many.conversations(),
    },

    // Project relationships
    projects: {
      user: r.one.users({
        from: r.projects.userId,
        to: r.users.id,
      }),

      documents: r.many.documents({
        from: r.projects.id.through(r.documentProjects.projectId),
        to: r.documents.id.through(r.documentProjects.documentId),
      }),

      conversations: r.many.conversations(),
    },

    // Document relationships
    documents: {
      user: r.one.users({
        from: r.documents.userId,
        to: r.users.id,
      }),

      progress: r.one.documentProgress({
        from: r.documents.id,
        to: r.documentProgress.documentId,
      }),

      chunks: r.many.documentChunks({
        from: r.documents.id,
        to: r.documentChunks.documentId,
      }),

      projects: r.many.projects({
        from: r.documents.id.through(r.documentProjects.documentId),
        to: r.projects.id.through(r.documentProjects.projectId),
      }),
    },

    // Document chunk relationships
    documentChunks: {
      document: r.one.documents({
        from: r.documentChunks.documentId,
        to: r.documents.id,
      }),
      user: r.one.users({
        from: r.documentChunks.userId,
        to: r.users.id,
      }),
    },

    // Document progress relationships
    documentProgress: {
      document: r.one.documents({
        from: r.documentProgress.documentId,
        to: r.documents.id,
      }),
    },

    // Junction table relationships
    documentProjects: {
      document: r.one.documents({
        from: r.documentProjects.documentId,
        to: r.documents.id,
      }),

      project: r.one.projects({
        from: r.documentProjects.projectId,
        to: r.projects.id,
      }),
    },

    // Conversation relationships
    conversations: {
      user: r.one.users({
        from: r.conversations.userId,
        to: r.users.id,
      }),

      project: r.one.projects({
        from: r.conversations.projectId,
        to: r.projects.id,
      }),

      messages: r.many.conversationMessages({
        from: r.conversations.id,
        to: r.conversationMessages.conversationId,
      }),
    },

    // Conversation message relationships
    conversationMessages: {
      conversation: r.one.conversations({
        from: r.conversationMessages.conversationId,
        to: r.conversations.id,
      }),
    },
  }),
);
