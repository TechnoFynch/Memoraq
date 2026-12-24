import { Module } from '@nestjs/common';
import { AiChatController } from './ai-chat.controller.js';
import { AiChatService } from './ai-chat.service.js';
import { UsersModule } from '@/users/users.module.js';
import { FileStorageModule } from '@/file-storage/file-storage.module.js';
import { JobsModule } from '@/jobs/jobs.module.js';
import { DatabaseModule } from '@/database/database.module.js';
import { ChatGenerationProcessor } from './chat-generation.processor.js';

@Module({
  controllers: [AiChatController],
  providers: [AiChatService, ChatGenerationProcessor],
  imports: [UsersModule, FileStorageModule, JobsModule, DatabaseModule],
})
export class AiChatModule {}
