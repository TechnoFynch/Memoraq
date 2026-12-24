import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

interface LimitRule {
  attempts: number;
  windowMs: number;
}

const RULES: Record<string, LimitRule> = {
  '/auth/login': { attempts: 5, windowMs: 60_000 },
  '/auth/register': { attempts: 5, windowMs: 60 * 60_000 },
  '/auth/forgot-password': { attempts: 5, windowMs: 60 * 60_000 },
  '/auth/resend-verification': { attempts: 5, windowMs: 60 * 60_000 },
  '/auth/reset-password': { attempts: 10, windowMs: 60 * 60_000 },
  '/auth/verify-email': { attempts: 20, windowMs: 60 * 60_000 },
};

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly attempts = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const path = request.path.replace(/^\/api\/v1/, '');
    const rule = RULES[path];
    if (!rule) return true;

    const now = Date.now();
    const key = `${request.ip ?? request.socket.remoteAddress ?? 'unknown'}:${path}`;
    const recent = (this.attempts.get(key) ?? []).filter(
      (timestamp) => now - timestamp < rule.windowMs,
    );

    if (recent.length >= rule.attempts) {
      throw new HttpException(
        'Too many attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.attempts.set(key, recent);
    if (this.attempts.size > 10_000) {
      for (const [entryKey, timestamps] of this.attempts) {
        if (timestamps.every((timestamp) => now - timestamp >= 60 * 60_000)) {
          this.attempts.delete(entryKey);
        }
      }
    }
    return true;
  }
}
