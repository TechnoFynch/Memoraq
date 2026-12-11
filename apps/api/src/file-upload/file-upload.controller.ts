import { Controller } from '@nestjs/common';
import { FileUploadService } from './file-upload.service.js';

@Controller('file-upload')
export class FileUploadController {
  constructor(private readonly fileUploadService: FileUploadService) {}
}
