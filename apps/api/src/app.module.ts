import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import appConfig, { envSchema } from '@/config/app.config.js';
import { DatabaseModule } from './database/database.module.js';
import { BullModule } from '@nestjs/bullmq';
import { WebsocketModule } from './websocket/websocket.module.js';
import { LoggerModule } from './common/loggers/logger.module.js';
import { APP_FILTER } from '@nestjs/core';
import { GlobalExceptionFilter } from '@/common/filters/global-exception.filter.js';
import { UsersModule } from './users/users.module.js';
import { FileUploadModule } from './file-upload/file-upload.module.js';
import { FileStorageModule } from './file-storage/file-storage.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { JwtModule } from '@nestjs/jwt';
import { ProjectModule } from './project/project.module.js';
import { AiChatModule } from './ai-chat/ai-chat.module.js';
import { BullBoardModule } from '@bull-board/nestjs';
import { ExpressAdapter } from '@bull-board/express';
import { bullBoardAuthMiddleware } from '@/common/middleware/bull-board-auth.middleware.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
      validationSchema: envSchema,
      envFilePath: ['../../.env'],
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('app.redis.host'),
          port: config.get<number>('app.redis.port'),
          maxRetriesPerRequest: null,
        },
        prefix: 'jobs',
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 5000,
          },
          removeOnComplete: {
            age: 24 * 60 * 60,
            count: 10,
          },
          removeOnFail: false,
        },
      }),
    }),
    BullBoardModule.forRoot({
      route: '/admin/queues',
      adapter: ExpressAdapter,
      middleware: bullBoardAuthMiddleware,
    }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('app.jwt.secret')!,
        signOptions: {
          expiresIn: config.get<number>('app.jwt.exp')!,
        },
      }),
    }),
    DatabaseModule,
    WebsocketModule,
    LoggerModule,
    UsersModule,
    FileUploadModule,
    FileStorageModule,
    JobsModule,
    ProjectModule,
    AiChatModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
