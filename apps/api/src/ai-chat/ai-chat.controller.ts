// apps/api/src/ai-chat/ai-chat.controller.ts
import { JwtAuthGuard } from '@/common/guards/auth.guard.js';
import { AiChatService } from '@/ai-chat/ai-chat.service.js';
import { UserQuerySchema } from '@/ai-chat/ai-chat.validate.js';
import { LoggedInUser } from '@/users/users.validator.js';
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Controller()
@UseGuards(JwtAuthGuard)
export class AiChatController {
  constructor(
    @Inject()
    private readonly aiChatService: AiChatService,
  ) {}

  @Post('projects/:projectId/conversations')
  async createConversation(
    @Req() req: Request,
    @Res() res: Response,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.aiChatService.createConversation(
      user.id,
      projectId,
    );
    return res.status(code).json(result);
  }

  @Get('projects/:projectId/conversations')
  async listConversations(
    @Req() req: Request,
    @Res() res: Response,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.aiChatService.listConversations(
      user.id,
      projectId,
    );
    return res.status(code).json(result);
  }

  @Get('conversations/:conversationId')
  async getConversation(
    @Req() req: Request,
    @Res() res: Response,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.aiChatService.getConversation(
      user.id,
      conversationId,
    );
    return res.status(code).json(result);
  }

  @Post('conversations/:conversationId/messages')
  async sendMessage(
    @Req() req: Request,
    @Res() res: Response,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() body: unknown,
  ) {
    const user = req.user as LoggedInUser;
    const parsed = UserQuerySchema.parse(body);
    const { code, result } = await this.aiChatService.enqueueMessage(
      user.id,
      conversationId,
      parsed.query,
      parsed.documentIds ?? [],
    );
    return res.status(code).json(result);
  }

  @Get('conversations/:conversationId/jobs/recoverable')
  async getRecoverableMessageJob(@Req() req: Request, @Res() res: Response, @Param('conversationId', ParseUUIDPipe) conversationId: string) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.aiChatService.getRecoverableMessageJob(user.id, conversationId);
    return res.status(code).json(result);
  }

  @Get('conversations/:conversationId/jobs/:jobId')
  async getMessageJob(@Req() req: Request, @Res() res: Response, @Param('conversationId', ParseUUIDPipe) conversationId: string, @Param('jobId') jobId: string) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.aiChatService.getMessageJob(user.id, conversationId, jobId);
    return res.status(code).json(result);
  }

  @Post('conversations/:conversationId/jobs/:jobId/cancel')
  async cancelMessageJob(@Req() req: Request, @Res() res: Response, @Param('conversationId', ParseUUIDPipe) conversationId: string, @Param('jobId') jobId: string) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.aiChatService.cancelMessageJob(user.id, conversationId, jobId);
    return res.status(code).json(result);
  }

  @Delete('conversations/:conversationId')
  async deleteConversation(
    @Req() req: Request,
    @Res() res: Response,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.aiChatService.deleteConversation(
      user.id,
      conversationId,
    );
    return res.status(code).json(result);
  }
}
