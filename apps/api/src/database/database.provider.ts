import { relations } from '@/database/schema/relations.js';
import {
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';

@Injectable()
export class DatabaseProvider implements OnApplicationShutdown, OnModuleInit {
  private readonly client: Client;
  readonly db;

  constructor(config: ConfigService) {
    this.client = new Client({
      connectionString: config.get<string>('app.database.uri'),
    });

    this.db = drizzle({ client: this.client, relations: relations });
  }

  async connect() {
    await this.client.connect();
  }

  async onApplicationShutdown() {
    await this.client.end();
  }

  async onModuleInit() {
    console.log('Trying DB Connection');

    await this.client.connect();
    await this.db.execute(sql`SELECT 1`);

    console.log('Database connected successfully');
  }
}
