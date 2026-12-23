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
      limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB per file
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
    } catch (error) {
      console.log(error);
      throw error;
    }
  }
}
