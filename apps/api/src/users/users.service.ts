import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';
import { TResponse } from '@/common/utils/response.util.js';
import { AuthToken, User } from '@/database/schema/user.model.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import type {
  LoginUserPayload,
  RegisterUserPayload,
} from '@/users/users.validator.js';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, gt } from 'drizzle-orm';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import type { Logger } from 'winston';
import bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { createTransport, type Transporter } from 'nodemailer';

type AuthTokenPurpose = 'verify_email' | 'reset_password';

@Injectable()
export class UsersService {
  private readonly mailer: Transporter;
  private readonly frontendUrl: string;
  private readonly mailFrom: string;

  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    @Inject()
    private readonly jwtService: JwtService,

    config: ConfigService,
  ) {
    const host = config.getOrThrow<string>('app.mailpit.host');
    const port = config.getOrThrow<number>('app.mailpit.port');
    const user = config.get<string>('app.mailpit.user');
    const password = config.get<string>('app.mailpit.password');

    this.mailer = createTransport({
      host,
      port,
      secure: port === 465,
      ...(user && password ? { auth: { user, pass: password } } : {}),
    });
    this.frontendUrl = config.getOrThrow<string>('app.frontendUrl').replace(/\/$/, '');
    this.mailFrom = config.getOrThrow<string>('app.mailpit.from');
  }

  async getCurrentUser(userId: string) {
    try {
      const [user] = await this.databaseProvider.db
        .select({
          id: User.id,
          name: User.name,
          email: User.email,
          isEmailVerified: User.isEmailVerified,
          createdAt: User.createdAt,
        })
        .from(User)
        .where(eq(User.id, userId))
        .limit(1);

      if (!user) {
        return TResponse(HttpStatusCodes.NOT_FOUND, false, 'User not found');
      }

      return TResponse(HttpStatusCodes.OK, true, 'Success', user);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async updateProfile(userId: string, name: string) {
    const [user] = await this.databaseProvider.db
      .update(User)
      .set({ name, updatedAt: new Date() })
      .where(eq(User.id, userId))
      .returning({
        id: User.id,
        name: User.name,
        email: User.email,
        isEmailVerified: User.isEmailVerified,
        createdAt: User.createdAt,
      });
    if (!user) return TResponse(HttpStatusCodes.NOT_FOUND, false, 'User not found');
    return TResponse(HttpStatusCodes.OK, true, 'Profile updated', user);
  }

  async registerUser(payload: RegisterUserPayload) {
    try {
      const existingUser = await this.findByEmail(payload.email);
      if (existingUser) {
        return TResponse(HttpStatusCodes.BAD_REQUEST, false, 'This user already exists');
      }

      const passwordHash = await bcrypt.hash(payload.password, 12);
      const email = payload.email.trim().toLowerCase();
      const [user] = await this.databaseProvider.db
        .insert(User)
        .values({
          name: payload.name,
          email,
          passwordHash,
          isEmailVerified: false,
        })
        .returning({ id: User.id, email: User.email, name: User.name });

      const token = await this.issueToken(user.id, 'verify_email', 24 * 60 * 60 * 1000);
      const sent = await this.sendAuthEmail(
        user.email,
        'Verify your Memoraq email',
        `${this.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`,
        'Verify email',
      );

      return TResponse(
        HttpStatusCodes.CREATED,
        true,
        sent
          ? 'Account created. Check your email for a verification link.'
          : 'Account created, but the email could not be sent. Use resend verification after mail is available.',
        { user },
      );
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async login(payload: LoginUserPayload) {
    try {
      const user = await this.findByEmail(payload.email);
      if (!user || !(await bcrypt.compare(payload.password, user.passwordHash))) {
        return TResponse(HttpStatusCodes.UNAUTHORIZED, false, 'Invalid email or password');
      }
      if (!user.isEmailVerified) {
        return TResponse(
          HttpStatusCodes.FORBIDDEN,
          false,
          'Verify your email before signing in.',
        );
      }

      const token = await this.jwtService.signAsync({ id: user.id, email: user.email });
      return TResponse(HttpStatusCodes.OK, true, 'Success', {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          isEmailVerified: user.isEmailVerified,
          createdAt: user.createdAt,
        },
        token,
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async verifyEmail(token: string) {
    const authToken = await this.consumeToken(token, 'verify_email');
    if (!authToken) {
      return TResponse(HttpStatusCodes.BAD_REQUEST, false, 'This verification link is invalid or expired.');
    }

    await this.databaseProvider.db
      .update(User)
      .set({ isEmailVerified: true, updatedAt: new Date() })
      .where(eq(User.id, authToken.userId));
    return TResponse(HttpStatusCodes.OK, true, 'Email verified. You can sign in now.');
  }

  async resendVerification(email: string) {
    const user = await this.findByEmail(email);
    if (user && !user.isEmailVerified) {
      const token = await this.issueToken(user.id, 'verify_email', 24 * 60 * 60 * 1000);
      await this.sendAuthEmail(
        user.email,
        'Verify your Memoraq email',
        `${this.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`,
        'Verify email',
      );
    }
    return TResponse(HttpStatusCodes.OK, true, 'If the account needs verification, a new link has been sent.');
  }

  async requestPasswordReset(email: string) {
    const user = await this.findByEmail(email);
    if (user) {
      const token = await this.issueToken(user.id, 'reset_password', 60 * 60 * 1000);
      await this.sendAuthEmail(
        user.email,
        'Reset your Memoraq password',
        `${this.frontendUrl}/reset-password?token=${encodeURIComponent(token)}`,
        'Reset password',
      );
    }
    return TResponse(HttpStatusCodes.OK, true, 'If an account exists for that email, a reset link has been sent.');
  }

  async resetPassword(token: string, password: string) {
    const authToken = await this.consumeToken(token, 'reset_password');
    if (!authToken) {
      return TResponse(HttpStatusCodes.BAD_REQUEST, false, 'This password reset link is invalid or expired.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await this.databaseProvider.db
      .update(User)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(User.id, authToken.userId));
    return TResponse(HttpStatusCodes.OK, true, 'Password updated. Sign in with your new password.');
  }

  async findByEmail(email: string) {
    try {
      const [user] = await this.databaseProvider.db
        .select()
        .from(User)
        .where(eq(User.email, email.trim().toLowerCase()))
        .limit(1);
      return user;
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  private async issueToken(
    userId: string,
    purpose: AuthTokenPurpose,
    lifetimeMs: number,
  ): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(token);
    await this.databaseProvider.db.transaction(async (tx) => {
      await tx.delete(AuthToken).where(and(eq(AuthToken.userId, userId), eq(AuthToken.purpose, purpose)));
      await tx.insert(AuthToken).values({
        userId,
        tokenHash,
        purpose,
        expiresAt: new Date(Date.now() + lifetimeMs),
      });
    });
    return token;
  }

  private async consumeToken(token: string, purpose: AuthTokenPurpose) {
    const tokenHash = this.hashToken(token);
    return this.databaseProvider.db.transaction(async (tx) => {
      const [authToken] = await tx
        .select()
        .from(AuthToken)
        .where(and(
          eq(AuthToken.tokenHash, tokenHash),
          eq(AuthToken.purpose, purpose),
          gt(AuthToken.expiresAt, new Date()),
        ))
        .for('update')
        .limit(1);
      if (!authToken) return null;
      await tx.delete(AuthToken).where(eq(AuthToken.id, authToken.id));
      return authToken;
    });
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async sendAuthEmail(
    to: string,
    subject: string,
    url: string,
    action: string,
  ): Promise<boolean> {
    try {
      await this.mailer.sendMail({
        from: this.mailFrom,
        to,
        subject,
        text: `${action}: ${url}\n\nThis link expires soon. If you did not request this, you can ignore this email.`,
        html: `<p><a href="${url}">${action}</a></p><p>This link expires soon. If you did not request this, you can ignore this email.</p>`,
      });
      return true;
    } catch (error) {
      this.logger.error('Unable to send authentication email', error);
      return false;
    }
  }
}
