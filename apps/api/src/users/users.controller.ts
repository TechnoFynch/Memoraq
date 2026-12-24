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
  type LoginUserPayload,
  RegisterUserSchema,
  type RegisterUserPayload,
  LoginUserSchema,
  UpdateProfileSchema,
} from '@/users/users.validator.js';
import z4 from 'zod/v4';
import type { Request, Response } from 'express';

@Controller('/')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('/users')
  async getAllUsers() {
    return await this.usersService.getAllUsers();
  }

  @Get('/users/me')
  @UseGuards(JwtAuthGuard)
  async getCurrentUser(@Req() req: Request, @Res() res: Response) {
    const user = req.user as LoggedInUser;
    const { code, result } = await this.usersService.getCurrentUser(user.id);

    return res.status(code).json(result);
  }

  @Patch('/users/me')
  @UseGuards(JwtAuthGuard)
  async updateCurrentUser(@Req() req: Request, @Res() res: Response, @Body() payload: unknown) {
    const parsed = UpdateProfileSchema.safeParse(payload);
    if (!parsed.success) return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message });
    const user = req.user as LoggedInUser;
    const { code, result } = await this.usersService.updateProfile(user.id, parsed.data.name);
    return res.status(code).json(result);
  }

  @Post('/auth/register')
  async registerUser(
    @Body() payload: RegisterUserPayload,
    @Res() res: Response,
  ) {
    try {
      z4.parse(RegisterUserSchema, payload);

      const { code, result } = await this.usersService.registerUser(payload);

      return res.status(code).json(result);
    } catch (error) {
      console.log(error);
      throw error;
    }
  }

  @Post('/auth/login')
  async loginUser(@Body() payload: LoginUserPayload, @Res() res: Response) {
    try {
      z4.parse(LoginUserSchema, payload);

      const { code, result } = await this.usersService.login(payload);

      return res.status(code).json(result);
    } catch (error) {
      console.log(error);
      throw error;
    }
  }
}
