import { DatabaseProvider } from '@/database/database.provider.js';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

@Injectable()
export class AppService {
  constructor(private readonly dbProvider: DatabaseProvider) {}

  getHello(): string {
    return 'Hello World';
  }
}
