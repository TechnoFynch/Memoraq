import { Module } from '@nestjs/common';
import { DocumentProcessingService } from './document-processing.service.js';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { QUEUES } from '@/common/constants/jobs.constants.js';
import { DocumentProcessor } from '@/jobs/document-processor.processor.js';
import { DocumentEmbeddingProcessor } from '@/jobs/document-embedding.processor.js';
import { DocumentEmbeddingService } from '@/jobs/document-embedding.service.js';
import { FileStorageModule } from '@/file-storage/file-storage.module.js';
import { HttpClientModule } from '@nestjs/http-client';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { WebsocketModule } from '@/websocket/websocket.module.js';

@Module({
  providers: [
    DocumentProcessingService,
    DocumentEmbeddingService,
    DocumentProcessor,
    DocumentEmbeddingProcessor,
  ],
  exports: [
    DocumentProcessingService,
    DocumentEmbeddingService,
    BullModule,
  ],
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('app.redis.host'),
          port: config.get<number>('app.redis.port'),
        },
      }),
    }),

    BullModule.registerQueue(
      {
        name: QUEUES.DOCUMENT_PROCESSING,
      },
      {
        name: QUEUES.DOCUMENT_EMBEDDING,
      },
      {
        name: QUEUES.CHAT_GENERATION,
      },
    ),
    BullBoardModule.forFeature(
      {
        name: QUEUES.DOCUMENT_PROCESSING,
        adapter: BullMQAdapter,
        options: {
          description: 'Document upload and Docling processing',
          readOnlyMode: true,
        },
      },
      {
        name: QUEUES.DOCUMENT_EMBEDDING,
        adapter: BullMQAdapter,
        options: {
          description: 'Document chunking and embedding',
          readOnlyMode: true,
        },
      },
      {
        name: QUEUES.CHAT_GENERATION,
        adapter: BullMQAdapter,
        options: {
          description: 'AI project chat responses and generated files',
          readOnlyMode: true,
        },
      },
    ),
    HttpClientModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        baseUrl: `${config.get<string>('app.docling.uri')}/v1`,
      }),
    }),
    FileStorageModule,
    WebsocketModule,
  ],
})
export class JobsModule {}
