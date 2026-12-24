import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';
import { TResponse } from '@/common/utils/response.util.js';
import { DatabaseProvider } from '@/database/database.provider.js';
import { User } from '@/database/schema/user.model.js';
import {
  LoginUserPayload,
  RegisterUserPayload,
} from '@/users/users.validator.js';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { WINSTON_MODULE_PROVIDER } from 'nest-winston';
import { Logger } from 'winston';
import bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class UsersService {
  constructor(
    @Inject(WINSTON_MODULE_PROVIDER)
    private readonly logger: Logger,

    @Inject()
    private readonly databaseProvider: DatabaseProvider,

    @Inject()
    private readonly jwtService: JwtService,
  ) {}

  async getAllUsers() {
    try {
      const users = await this.databaseProvider.db.select().from(User);
      return users;
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async getCurrentUser(userId: string) {
    try {
      const [user] = await this.databaseProvider.db
        .select({
          id: User.id,
          name: User.name,
          email: User.email,
          createdAt: User.createdAt,
        })
        .from(User)
        .where(eq(User.id, userId))
        .limit(1);

      if (!user) {
        return TResponse(
          HttpStatusCodes.NOT_FOUND,
          false,
          'User not found',
        );
      }

      return TResponse(HttpStatusCodes.OK, true, 'Success', user);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async updateProfile(userId: string, name: string) {
    const [user] = await this.databaseProvider.db.update(User).set({ name, updatedAt: new Date() }).where(eq(User.id, userId)).returning({ id: User.id, name: User.name, email: User.email, createdAt: User.createdAt });
    if (!user) return TResponse(HttpStatusCodes.NOT_FOUND, false, 'User not found');
    return TResponse(HttpStatusCodes.OK, true, 'Profile updated', user);
  }

  async registerUser(payload: RegisterUserPayload) {
    try {
      const existingUser = await this.findByEmail(payload.email);

      if (existingUser) {
        return TResponse(
          HttpStatusCodes.BAD_REQUEST,
          false,
          'This user already exists',
        );
      }

      const hashedPassword = await bcrypt.hash(payload.password, 10);

      const [user] = await this.databaseProvider.db
        .insert(User)
        .values({
          name: payload.name,
          email: payload.email,
          passwordHash: hashedPassword,
          isEmailVerified: true,
          updatedAt: new Date(),
          createdAt: new Date(),
        })
        .returning({
          id: User.id,
          email: User.email,
          name: User.name,
        });

      return TResponse(HttpStatusCodes.CREATED, true, 'User Registered', {
        user,
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async login(payload: LoginUserPayload) {
    try {
      const { email, password } = payload;

      const user = await this.findByEmail(email);

      if (!user) {
        return TResponse(
          HttpStatusCodes.UNAUTHORIZED,
          false,
          'Invalid credentials',
        );
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);

      if (!isValid) {
        return TResponse(
          HttpStatusCodes.UNAUTHORIZED,
          false,
          'Invalid credentials',
        );
      }

      const token = await this.jwtService.signAsync({
        id: user.id,
        email: user.email,
      });

      return TResponse(HttpStatusCodes.OK, true, 'Success', {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          isEmailVerified: user.isEmailVerified,
        },
        token,
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  async findByEmail(email: string) {
    try {
      const [user] = await this.databaseProvider.db
        .select()
        .from(User)
        .where(eq(User.email, email))
        .limit(1);
      return user;
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }
}
