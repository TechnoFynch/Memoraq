import { Module } from '@nestjs/common';
import { ProjectController } from './project.controller.js';
import { ProjectService } from './project.service.js';
import { UsersModule } from '@/users/users.module.js';

@Module({
  controllers: [ProjectController],
  providers: [ProjectService],
  imports: [UsersModule],
})
export class ProjectModule {}
