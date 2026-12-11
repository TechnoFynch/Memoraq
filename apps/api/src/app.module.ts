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
    DatabaseModule,
    WebsocketModule,
    LoggerModule,
    UsersModule,
    FileUploadModule,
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
