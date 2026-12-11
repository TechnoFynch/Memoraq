import { S3_CLIENT } from '@/common/constants/storage.constants.js';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import { FileStorageService } from './file-storage.service.js';

@Module({
  providers: [
    {
      provide: S3_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        return new S3Client({
          endpoint: config.getOrThrow<string>('app.rustfs.endpoint'),
          region: config.getOrThrow<string>('app.rustfs.region'),
          credentials: {
            accessKeyId: config.getOrThrow<string>('app.rustfs.accessKey'),
            secretAccessKey: config.getOrThrow<string>('app.rustfs.secretKey'),
          },
          forcePathStyle: config.getOrThrow<boolean>(
            'app.rustfs.forcePathStyle',
          ),
        });
      },
    },
    FileStorageService,
  ],
  exports: [FileStorageService],
})
export class FileStorageModule {}
