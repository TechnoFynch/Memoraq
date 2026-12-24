import {
  Controller,
  Delete,
  Get,
  Post,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileUploadService } from './file-upload.service.js';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { JwtAuthGuard } from '@/common/guards/auth.guard.js';
import { LoggedInUser } from '@/users/users.validator.js';

@Controller('documents')
export class FileUploadController {
  constructor(private readonly fileUploadService: FileUploadService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async listDocuments(
    @Req() req: Request,
    @Query() query: Record<string, string>,
    @Res() res: Response,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.fileUploadService.listDocuments(
      user,
      query,
    );

    return res.status(code).json({ statusCode: code, ...result });
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async getDocumentById(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.fileUploadService.getDocumentById(
      id,
      user,
    );

    return res.status(code).json({ statusCode: code, ...result });
  }

  @Get(':id/download')
  @UseGuards(JwtAuthGuard)
  async downloadDocument(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request, @Res() res: Response) {
    const user = req.user as LoggedInUser;
    const file = await this.fileUploadService.downloadDocument(id, user);
    if (!file) return res.status(404).json({ success: false, message: 'Document not found' });
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    return res.status(200).send(file.buffer);
  }

  @Post(':id/retry')
  @UseGuards(JwtAuthGuard)
  async retryDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.fileUploadService.retryDocument(
      id,
      user,
    );

    return res.status(code).json({ statusCode: code, ...result });
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.fileUploadService.deleteDocument(
      id,
      user,
    );

    return res.status(code).json({ statusCode: code, ...result });
  }

  @Post('upload')
  @UseInterceptors(
    FilesInterceptor('files', 3, {
      storage: diskStorage({
        destination: tmpdir(),
        filename: (_request, _file, callback) => callback(null, randomUUID()),
      }),
      limits: {
        fileSize: 50 * 1024 * 1024, // 50 MB per file
      },
    }),
  )
  @UseGuards(JwtAuthGuard)
  async upload(
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req: Request,
    @Res() res: Response,
  ) {
    try {
      const user = req.user as LoggedInUser;

      const { code, result } = await this.fileUploadService.uploadFile(
        files,
        user,
      );

      return res.status(code).json(result);
    } finally {
      await Promise.allSettled(
        (files ?? [])
          .filter((file) => file.path)
          .map((file) => unlink(file.path)),
      );
    }
  }
}
