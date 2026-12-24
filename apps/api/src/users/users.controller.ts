import { ACCESS_TOKEN_COOKIE } from '@/common/constants/auth.constants.js';
import { AuthRateLimitGuard } from '@/common/guards/auth-rate-limit.guard.js';
import { JwtAuthGuard } from '@/common/guards/auth.guard.js';
import type { LoggedInUser } from '@/users/users.validator.js';
import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import {
  EmailOnlySchema,
  LoginUserSchema,
  RegisterUserSchema,
  ResetPasswordSchema,
  TokenOnlySchema,
  UpdateProfileSchema,
} from '@/users/users.validator.js';
import type { Request, Response } from 'express';

@Controller('/')
export class UsersController {
  private readonly cookieSecure: boolean;

  constructor(private readonly usersService: UsersService) {
    this.cookieSecure = process.env.NODE_ENV === 'production';
  }

  @Get('/users/me')
  @UseGuards(JwtAuthGuard)
  async getCurrentUser(@Req() req: Request, @Res() res: Response) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.usersService.getCurrentUser(user.id);
    return res.status(code).json({ statusCode: code, ...result });
  }

  @Patch('/users/me')
  @UseGuards(JwtAuthGuard)
  async updateCurrentUser(@Req() req: Request, @Res() res: Response, @Body() payload: unknown) {
    const parsed = UpdateProfileSchema.safeParse(payload);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
    }
    const user = req.user as LoggedInUser;
    const { code, result } = await this.usersService.updateProfile(user.id, parsed.data.name);
    return res.status(code).json({ statusCode: code, ...result });
  }

  @Post('/auth/register')
  @UseGuards(AuthRateLimitGuard)
  async registerUser(@Body() payload: unknown, @Res() res: Response) {
    const parsed = RegisterUserSchema.parse(payload);
    const { code, result } = await this.usersService.registerUser(parsed);
    return res.status(code).json({ statusCode: code, ...result });
  }

  @Post('/auth/login')
  @UseGuards(AuthRateLimitGuard)
  async loginUser(@Body() payload: unknown, @Res() res: Response) {
    const parsed = LoginUserSchema.parse(payload);
    const { code, result } = await this.usersService.login(parsed);
    const loginData = result.data as
      | { user: unknown; token: string }
      | undefined;

    if (code === 200 && loginData?.token) {
      res.cookie(ACCESS_TOKEN_COOKIE, loginData.token, {
        httpOnly: true,
        secure: this.cookieSecure,
        sameSite: 'strict',
        path: '/',
        ...(parsed.rememberMe ? { maxAge: 7 * 24 * 60 * 60 * 1000 } : {}),
      });
      return res.status(code).json({
        statusCode: code,
        ...result,
        data: { user: loginData.user },
      });
    }
    return res.status(code).json({ statusCode: code, ...result });
  }

  @Post('/auth/logout')
  async logout(@Res() res: Response) {
    res.clearCookie(ACCESS_TOKEN_COOKIE, {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: 'strict',
      path: '/',
    });
    return res.status(204).send();
  }

  @Post('/auth/verify-email')
  @UseGuards(AuthRateLimitGuard)
  async verifyEmail(@Body() payload: unknown, @Res() res: Response) {
    const parsed = TokenOnlySchema.parse(payload);
    const { code, result } = await this.usersService.verifyEmail(parsed.token);
    return res.status(code).json({ statusCode: code, ...result });
  }

  @Post('/auth/resend-verification')
  @UseGuards(AuthRateLimitGuard)
  async resendVerification(@Body() payload: unknown, @Res() res: Response) {
    const parsed = EmailOnlySchema.parse(payload);
    const { code, result } = await this.usersService.resendVerification(parsed.email);
    return res.status(code).json({ statusCode: code, ...result });
  }

  @Post('/auth/forgot-password')
  @UseGuards(AuthRateLimitGuard)
  async forgotPassword(@Body() payload: unknown, @Res() res: Response) {
    const parsed = EmailOnlySchema.parse(payload);
    const { code, result } = await this.usersService.requestPasswordReset(parsed.email);
    return res.status(code).json({ statusCode: code, ...result });
  }

  @Post('/auth/reset-password')
  @UseGuards(AuthRateLimitGuard)
  async resetPassword(@Body() payload: unknown, @Res() res: Response) {
    const parsed = ResetPasswordSchema.parse(payload);
    const { code, result } = await this.usersService.resetPassword(parsed.token, parsed.password);
    return res.status(code).json({ statusCode: code, ...result });
  }
}
