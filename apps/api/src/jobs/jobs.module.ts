import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service.js';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { QUEUES } from '@/common/constants/jobs.constants.js';
import { JobProcessor } from '@/jobs/jobs.processor.js';

@Module({
  providers: [JobsService, JobProcessor],
  exports: [JobsService, BullModule],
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

    BullModule.registerQueue({
      name: QUEUES.DOCUMENT_PROCESSING,
    }),
  ],
})
export class JobsModule {}
