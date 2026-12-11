import { QUEUES } from '@/common/constants/jobs.constants.js';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import { Job } from 'bullmq';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';

@Processor(QUEUES.DOCUMENT_PROCESSING)
export class JobProcessor extends WorkerHost {
  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,
  ) {
    super();
  }

  async process(job: Job): Promise<any> {
    this.logger.log('info', `Received Job: ${job.id}`);
  }
}
