import { JwtAuthGuard } from '@/common/guards/auth.guard.js';
import { ProjectService } from '@/project/project.service.js';
import {
  LinkProjectDocumentsSchema,
  type CreateProjectPayload,
  UpdateProjectSchema,
} from '@/project/project.validator.js';
import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';
import { TResponse } from '@/common/utils/response.util.js';
import { LoggedInUser } from '@/users/users.validator.js';
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Patch,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Controller('projects')
@UseGuards(JwtAuthGuard)
export class ProjectController {
  constructor(
    @Inject()
    private readonly projectService: ProjectService,
  ) {}

  @Get()
  async getAllProjects(@Req() req: Request, @Res() res: Response) {
    const user = req.user as LoggedInUser;

    const { code, result } = await this.projectService.getAllProjects(user.id);

    return res.status(code).json(result);
  }

  @Post()
  async createProject(
    @Req() req: Request,
    @Res() res: Response,
    @Body() payload: CreateProjectPayload,
  ) {
    const user = req.user as LoggedInUser;

    const { code, result } = await this.projectService.createProject(
      user.email,
      payload,
    );

    return res.status(code).json(result);
  }

  @Get(':projectId')
  async getProjectById(
    @Req() req: Request,
    @Res() res: Response,
    @Param('projectId') projectId: string,
  ) {
    const user = req.user as LoggedInUser;

    const { code, result } = await this.projectService.getProjectById(
      user.email,
      projectId,
    );

    return res.status(code).json(result);
  }

  @Patch(':projectId')
  async updateProject(@Req() req: Request, @Res() res: Response, @Param('projectId') projectId: string, @Body() payload: unknown) {
    const parsed = UpdateProjectSchema.safeParse(payload);
    if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
    const user = req.user as LoggedInUser;
    const { code, result } = await this.projectService.updateProject(user.id, projectId, parsed.data);
    return res.status(code).json(result);
  }

  @Delete(':projectId')
  async deleteProject(@Req() req: Request, @Res() res: Response, @Param('projectId') projectId: string) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.projectService.deleteProject(user.id, projectId);
    return res.status(code).json(result);
  }

  @Post(':projectId/documents')
  async addDocuments(
    @Req() req: Request,
    @Res() res: Response,
    @Param('projectId') projectId: string,
    @Body() payload: unknown,
  ) {
    const parsed = LinkProjectDocumentsSchema.safeParse(payload);
    if (!parsed.success) {
      const { code, result } = TResponse(
        HttpStatusCodes.BAD_REQUEST,
        false,
        'Provide between 1 and 200 valid document IDs',
      );
      return res.status(code).json(result);
    }

    const user = req.user as LoggedInUser;
    const { code, result } = await this.projectService.addDocuments(
      user.email,
      projectId,
      parsed.data,
    );
    return res.status(code).json(result);
  }

  @Delete(':projectId/documents/:documentId')
  async removeDocument(
    @Req() req: Request,
    @Res() res: Response,
    @Param('projectId') projectId: string,
    @Param('documentId') documentId: string,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.projectService.removeDocument(
      user.email,
      projectId,
      documentId,
    );
    return res.status(code).json(result);
  }
}
