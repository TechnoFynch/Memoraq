import { Module } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { UsersController } from './users.controller.js';
import { JwtAuthGuard } from '@/common/guards/auth.guard.js';
import { AuthRateLimitGuard } from '@/common/guards/auth-rate-limit.guard.js';

@Module({
  controllers: [UsersController],
  providers: [UsersService, JwtAuthGuard, AuthRateLimitGuard],
  exports: [UsersService],
})
export class UsersModule {}
