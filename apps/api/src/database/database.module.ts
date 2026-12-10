import { Global, Module } from '@nestjs/common';
import { DatabaseProvider } from './database.provider.js';

@Module({
  providers: [DatabaseProvider],
  exports: [DatabaseProvider],
})
@Global()
export class DatabaseModule {}
