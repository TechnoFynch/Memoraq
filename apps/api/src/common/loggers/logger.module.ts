import { loggerConfig } from '@/config/logger.config.js';
import { Global, Module } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';

@Global()
@Module({
  imports: [WinstonModule.forRoot(loggerConfig)],
  exports: [WinstonModule],
})
export class LoggerModule {}
