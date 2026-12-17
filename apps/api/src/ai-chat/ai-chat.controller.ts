import { AiChatService } from '@/ai-chat/ai-chat.service.js';
import { JwtAuthGuard } from '@/common/guards/auth.guard.js';
import { Controller, Inject, UseGuards } from '@nestjs/common';

@Controller('ai-chat')
@UseGuards(JwtAuthGuard)
export class AiChatController {
  constructor(
    @Inject()
    private readonly aiChatService: AiChatService,
  ) {}
}
