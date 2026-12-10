import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ZodError } from 'zod';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,
  ) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let errors: unknown = undefined;

    // NestJS HTTP exceptions
    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();

      const exceptionResponse = exception.getResponse();

      message =
        typeof exceptionResponse === 'string'
          ? exceptionResponse
          : ((exceptionResponse as any).message ?? exception.message);
    }

    // Zod validation errors
    else if (exception instanceof ZodError) {
      statusCode = HttpStatus.BAD_REQUEST;
      message = 'Validation failed';

      errors = exception.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
    }

    // PostgreSQL errors
    else {
      const dbCode = this.getDatabaseErrorCode(exception);

      switch (dbCode) {
        case '23505':
          statusCode = HttpStatus.CONFLICT;
          message = 'A record with these details already exists.';
          break;

        case '23503':
          statusCode = HttpStatus.CONFLICT;
          message = 'The referenced record does not exist or is in use.';
          break;

        case '23502':
        case '22P02':
          statusCode = HttpStatus.BAD_REQUEST;
          message = 'Invalid data provided.';
          break;

        case '40001':
        case '40P01':
        case '08006':
        case '08003':
        case '57P01':
          statusCode = HttpStatus.SERVICE_UNAVAILABLE;
          message = 'Database temporarily unavailable.';
          break;
      }
    }

    // Logging
    const context = GlobalExceptionFilter.name;

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        exception instanceof Error ? exception.stack! : String(exception),
        { context },
      );
    } else {
      this.logger.warn(`${statusCode}: ${String(message)}`, { context });
    }

    response.status(statusCode).json({
      statusCode,
      message,
      ...(errors ? { errors } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }

  private getDatabaseErrorCode(exception: unknown): string | undefined {
    let current = exception;

    while (current && typeof current === 'object') {
      const error = current as {
        code?: unknown;
        cause?: unknown;
      };

      if (typeof error.code === 'string' && /^[0-9A-Z]{5}$/.test(error.code)) {
        return error.code;
      }

      current = error.cause;
    }

    return undefined;
  }
}
