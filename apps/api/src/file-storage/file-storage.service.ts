import { S3_CLIENT } from '@/common/constants/storage.constants.js';
import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  PutObjectCommandOutput,
  S3Client,
} from '@aws-sdk/client-s3';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';
import type { Readable } from 'node:stream';

@Injectable()
export class FileStorageService {
  private readonly bucket: string;

  constructor(
    @Inject(S3_CLIENT)
    private readonly s3Client: S3Client,

    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    config: ConfigService,
  ) {
    this.bucket = config.getOrThrow<string>('app.rustfs.bucket');
  }

  async uploadFile(
    key: string,
    body: Buffer | Readable,
    contentType: string,
    contentLength?: number,
  ): Promise<string> {
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ...(contentLength === undefined ? {} : { ContentLength: contentLength }),
      });

      const result = await this.s3Client.send(command);

      if (result.$metadata.httpStatusCode === HttpStatusCodes.OK) {
        return key;
      }

      throw new Error(`Unable to upload the file: ${key}`);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async getFile(key: string) {
    const response = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );

    return response.Body;
  }

  async deleteFile(key: string): Promise<void> {
    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}
