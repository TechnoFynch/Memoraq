import { LoggedInUser } from '@/users/users.validator.js';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { ACCESS_TOKEN_COOKIE } from '@/common/constants/auth.constants.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly frontendOrigin: string;

  constructor(
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.frontendOrigin = config.getOrThrow<string>('app.frontendUrl').replace(/\/$/, '');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const cookieToken = this.readCookie(request, ACCESS_TOKEN_COOKIE);
    const authHeader = request.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length)
      : null;
    const token = cookieToken ?? bearerToken;

    if (!token) {
      throw new UnauthorizedException(
        'Missing or invalid authorization header',
      );
    }

    if (
      cookieToken &&
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
      request.headers.origin &&
      request.headers.origin !== this.frontendOrigin
    ) {
      throw new UnauthorizedException('Request origin is not allowed');
    }

    try {
      const payload: LoggedInUser = await this.jwtService.verifyAsync(token);

      request['user'] = payload;

      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private readCookie(request: Request, name: string): string | null {
    const cookieHeader = request.headers.cookie;
    if (!cookieHeader) return null;
    const prefix = `${name}=`;
    const pair = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
    if (!pair) return null;
    try {
      return decodeURIComponent(pair.slice(prefix.length));
    } catch {
      return null;
    }
  }
}
