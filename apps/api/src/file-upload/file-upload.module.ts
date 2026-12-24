import { Module } from '@nestjs/common';
import { FileUploadService } from './file-upload.service.js';
import { FileUploadController } from './file-upload.controller.js';
import { FileStorageModule } from '@/file-storage/file-storage.module.js';
import { DatabaseModule } from '@/database/database.module.js';
import { UsersModule } from '@/users/users.module.js';
import { JobsModule } from '@/jobs/jobs.module.js';
import { WebsocketModule } from '@/websocket/websocket.module.js';

@Module({
  controllers: [FileUploadController],
  providers: [FileUploadService],
  imports: [
    FileStorageModule,
    DatabaseModule,
    UsersModule,
    JobsModule,
    WebsocketModule,
  ],
})
export class FileUploadModule {}
