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
    const controller = new AbortController();
    const checkCancellation = async () => {
      if (await this.aiChatService.isChatJobCancelled(String(job.id))) controller.abort();
    };
    const timer = setInterval(() => void checkCancellation(), 300);
    timer.unref?.();
    try {
      await checkCancellation();
      return await this.aiChatService.processMessageHandler(
        job.data.userId,
        job.data.conversationId,
        job.data.query,
        job.data.documentIds,
        (stage, percent) => job.updateProgress({ stage, percent }),
        controller.signal,
      );
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      return this.aiChatService.persistInterruptedExchange(
        job.data.userId,
        job.data.conversationId,
        job.data.query,
      );
    } finally {
      clearInterval(timer);
      await this.aiChatService.clearChatJobCancellation(String(job.id)).catch(() => undefined);
    }
  }
}
