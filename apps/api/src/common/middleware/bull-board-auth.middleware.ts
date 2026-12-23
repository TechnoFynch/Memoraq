import type { NextFunction, Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';

function matchesCredential(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

export function bullBoardAuthMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const username = process.env.BULL_BOARD_USERNAME;
  const password = process.env.BULL_BOARD_PASSWORD;

  // Never expose the operations dashboard until explicit credentials are set.
  if (!username || !password) {
    response.sendStatus(404);
    return;
  }

  const authorization = request.headers.authorization;
  const encodedCredentials = authorization?.startsWith('Basic ')
    ? authorization.slice('Basic '.length)
    : '';

  let suppliedUsername = '';
  let suppliedPassword = '';
  try {
    const credentials = Buffer.from(encodedCredentials, 'base64').toString(
      'utf-8',
    );
    const separator = credentials.indexOf(':');
    if (separator >= 0) {
      suppliedUsername = credentials.slice(0, separator);
      suppliedPassword = credentials.slice(separator + 1);
    }
  } catch {
    // Invalid credentials are handled by the common unauthorized response.
  }

  if (
    matchesCredential(suppliedUsername, username) &&
    matchesCredential(suppliedPassword, password)
  ) {
    next();
    return;
  }

  response.setHeader('WWW-Authenticate', 'Basic realm="Memoraq job monitor"');
  response.sendStatus(401);
}
