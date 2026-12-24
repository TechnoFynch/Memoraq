import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';
import { TResponse } from '@/common/utils/response.util.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import { DocumentProject } from '@/database/schema/document-project.model.js';
import { Document } from '@/database/schema/document.model.js';
import { Project } from '@/database/schema/project.model.js';
import {
  CreateProjectPayload,
  LinkProjectDocumentsPayload,
  UpdateProjectPayload,
} from '@/project/project.validator.js';
import { UsersService } from '@/users/users.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';

@Injectable()
export class ProjectService {
  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    @Inject()
    private readonly userService: UsersService,
  ) {}

  async getAllProjects(userId: string) {
    try {
      const projects = await this.databaseProvider.db
        .select()
        .from(Project)
        .where(eq(Project.userId, userId));

      const projectIds = projects.map((project) => project.id);
      const documentProjectRelations = projectIds.length
        ? await this.databaseProvider.db
            .select()
            .from(DocumentProject)
            .where(inArray(DocumentProject.projectId, projectIds))
        : [];

      const documentIdsByProject = new Map<string, string[]>();
      for (const relation of documentProjectRelations) {
        const documentIds = documentIdsByProject.get(relation.projectId) ?? [];
        documentIds.push(relation.documentId);
        documentIdsByProject.set(relation.projectId, documentIds);
      }

      const projectsWithDocumentIds = projects.map((project) => ({
        ...project,
        documentIds: documentIdsByProject.get(project.id) ?? [],
      }));

      return TResponse(
        HttpStatusCodes.OK,
        true,
        'Fetched',
        projectsWithDocumentIds,
      );
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async updateProject(userId: string, projectId: string, payload: UpdateProjectPayload) {
    const [project] = await this.databaseProvider.db.update(Project).set({ name: payload.name, description: payload.description?.trim() || null, updatedAt: new Date() }).where(and(eq(Project.id, projectId), eq(Project.userId, userId))).returning();
    if (!project) return TResponse(HttpStatusCodes.NOT_FOUND, false, 'Project not found');
    const relations = await this.databaseProvider.db.select({ documentId: DocumentProject.documentId }).from(DocumentProject).where(eq(DocumentProject.projectId, projectId));
    return TResponse(HttpStatusCodes.OK, true, 'Project updated', { ...project, documentIds: relations.map((r) => r.documentId) });
  }

  async deleteProject(userId: string, projectId: string) {
    const deleted = await this.databaseProvider.db.delete(Project).where(and(eq(Project.id, projectId), eq(Project.userId, userId))).returning({ id: Project.id });
    if (deleted.length === 0) return TResponse(HttpStatusCodes.NOT_FOUND, false, 'Project not found');
    return TResponse(HttpStatusCodes.OK, true, 'Project deleted');
  }

  async createProject(userEmail: string, payload: CreateProjectPayload) {
    try {
      const user = await this.userService.findByEmail(userEmail);

      if (!user) {
        return TResponse(HttpStatusCodes.UNAUTHORIZED, false, 'Unauthorized');
      }

      const [project] = await this.databaseProvider.db
        .insert(Project)
        .values({
          userId: user.id,
          name: payload.name,
          description: payload.description?.trim() || null,
        })
        .returning();

      return TResponse(HttpStatusCodes.CREATED, true, 'Created', {
        ...project,
        documentIds: [],
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async getProjectById(userEmail: string, projectId: string) {
    try {
      const user = await this.userService.findByEmail(userEmail);
      if (!user) {
        return TResponse(HttpStatusCodes.UNAUTHORIZED, false, 'Unauthorized');
      }

      const [project] = await this.databaseProvider.db
        .select()
        .from(Project)
        .where(and(eq(Project.id, projectId), eq(Project.userId, user.id)))
        .limit(1);

      if (!project) {
        return TResponse(HttpStatusCodes.NOT_FOUND, false, 'Project not found');
      }

      const relations = await this.databaseProvider.db
        .select({ documentId: DocumentProject.documentId })
        .from(DocumentProject)
        .where(eq(DocumentProject.projectId, project.id));

      return TResponse(HttpStatusCodes.OK, true, 'Fetched', {
        ...project,
        documentIds: relations.map((relation) => relation.documentId),
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async addDocuments(
    userEmail: string,
    projectId: string,
    payload: LinkProjectDocumentsPayload,
  ) {
    try {
      const user = await this.userService.findByEmail(userEmail);
      if (!user) {
        return TResponse(HttpStatusCodes.UNAUTHORIZED, false, 'Unauthorized');
      }

      const [project] = await this.databaseProvider.db
        .select()
        .from(Project)
        .where(and(eq(Project.id, projectId), eq(Project.userId, user.id)))
        .limit(1);
      if (!project) {
        return TResponse(HttpStatusCodes.NOT_FOUND, false, 'Project not found');
      }

      const documentIds = [...new Set(payload.documentIds)];
      const ownedDocuments = await this.databaseProvider.db
        .select({ id: Document.id })
        .from(Document)
        .where(
          and(
            eq(Document.userId, user.id),
            inArray(Document.id, documentIds),
          ),
        );
      if (ownedDocuments.length !== documentIds.length) {
        return TResponse(
          HttpStatusCodes.NOT_FOUND,
          false,
          'One or more documents were not found in your library',
        );
      }

      await this.databaseProvider.db
        .insert(DocumentProject)
        .values(documentIds.map((documentId) => ({ documentId, projectId })))
        .onConflictDoNothing();

      const relations = await this.databaseProvider.db
        .select({ documentId: DocumentProject.documentId })
        .from(DocumentProject)
        .where(eq(DocumentProject.projectId, projectId));

      return TResponse(HttpStatusCodes.OK, true, 'Documents linked', {
        ...project,
        documentIds: relations.map((relation) => relation.documentId),
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async removeDocument(userEmail: string, projectId: string, documentId: string) {
    try {
      const user = await this.userService.findByEmail(userEmail);
      if (!user) {
        return TResponse(HttpStatusCodes.UNAUTHORIZED, false, 'Unauthorized');
      }

      const [project] = await this.databaseProvider.db
        .select()
        .from(Project)
        .where(and(eq(Project.id, projectId), eq(Project.userId, user.id)))
        .limit(1);
      if (!project) {
        return TResponse(HttpStatusCodes.NOT_FOUND, false, 'Project not found');
      }

      const [document] = await this.databaseProvider.db
        .select({ id: Document.id })
        .from(Document)
        .where(and(eq(Document.id, documentId), eq(Document.userId, user.id)))
        .limit(1);
      if (!document) {
        return TResponse(HttpStatusCodes.NOT_FOUND, false, 'Document not found');
      }

      await this.databaseProvider.db
        .delete(DocumentProject)
        .where(
          and(
            eq(DocumentProject.projectId, projectId),
            eq(DocumentProject.documentId, documentId),
          ),
        );

      const relations = await this.databaseProvider.db
        .select({ documentId: DocumentProject.documentId })
        .from(DocumentProject)
        .where(eq(DocumentProject.projectId, projectId));

      return TResponse(HttpStatusCodes.OK, true, 'Document unlinked', {
        ...project,
        documentIds: relations.map((relation) => relation.documentId),
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }
}
