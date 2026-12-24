import { QUEUES } from '@/common/constants/jobs.constants.js';
import { AiChatService } from '@/ai-chat/ai-chat.service.js';
import { Inject } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';

interface ChatGenerationData {
  userId: string;
  conversationId: string;
  query: string;
  documentIds: string[];
}

@Processor(QUEUES.CHAT_GENERATION)
export class ChatGenerationProcessor extends WorkerHost {
  constructor(@Inject() private readonly aiChatService: AiChatService) {
    super();
  }

  async process(job: Job<ChatGenerationData>) {
    return this.aiChatService.processMessageHandler(
      job.data.userId,
      job.data.conversationId,
      job.data.query,
      job.data.documentIds,
      (stage, percent) => job.updateProgress({ stage, percent }),
    );
  }
}
