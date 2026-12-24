import { registerAs } from '@nestjs/config';
import { z } from 'zod';

export default registerAs('app', () => ({
  database: {
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    name: process.env.POSTGRES_DB,
    uri: process.env.DATABASE_URL,
  },
  redis: {
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT),
  },
  mailpit: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    user: process.env.SMTP_USER,
    password: process.env.SMTP_PASSWORD,
    from: process.env.SMTP_FROM,
  },
  port: Number(process.env.PORT ?? 3001),
  bullBoard: {
    username: process.env.BULL_BOARD_USERNAME,
    password: process.env.BULL_BOARD_PASSWORD,
  },
  docling: {
    uri: process.env.DOCLING_BASE_URL,
    pollIntervalMs: Number(process.env.DOCLING_POLL_INTERVAL_MS ?? 2000),
    pollTimeoutMs: Number(process.env.DOCLING_POLL_TIMEOUT_MS ?? 300000),
  },
  rustfs: {
    accessKey: process.env.RUSTFS_ACCESS_KEY,
    secretKey: process.env.RUSTFS_SECRET_KEY,
    endpoint: process.env.RUSTFS_ENDPOINT,
    consoleUrl: process.env.RUSTFS_CONSOLE_URL,
    region: process.env.RUSTFS_REGION,
    bucket: process.env.RUSTFS_BUCKET,
    forcePathStyle: process.env.RUSTFS_FORCE_PATH_STYLE === 'true',
  },
  ai: {
    uri: process.env.OLLAMA_BASE_URL,
    models: {
      embedding: process.env.EMBEDDING_MODEL,
      language: process.env.LANGUAGE_MODEL,
    },
    embedding: {
      dimensions: Number(process.env.EMBEDDING_DIMENSIONS ?? 768),
      batchSize: Number(process.env.EMBEDDING_BATCH_SIZE ?? 16),
      maxChunkChars: Number(process.env.EMBEDDING_MAX_CHUNK_CHARS ?? 1500),
      chunkOverlapChars: Number(process.env.EMBEDDING_CHUNK_OVERLAP_CHARS ?? 200),
    },
  },
  frontendUrl: process.env.FRONTEND_URL,
  jwt: {
    secret: process.env.JWT_SECRET,
    exp: process.env.JWT_EXPIRATION,
  },
}));

export const envSchema = z.object({
  // PostgreSQL
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
  DATABASE_URL: z.url(),

  // Redis
  REDIS_HOST: z.string().min(1),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535),

  // Mailpit
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_USER: z.string(),
  SMTP_PASSWORD: z.string(),
  SMTP_FROM: z.email(),

  // Docling
  DOCLING_BASE_URL: z.url(),
  DOCLING_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(2000),
  DOCLING_POLL_TIMEOUT_MS: z.coerce.number().int().positive().default(300000),

  // RustFS
  RUSTFS_ACCESS_KEY: z.string().min(1),
  RUSTFS_SECRET_KEY: z.string().min(1),
  RUSTFS_ENDPOINT: z.url(),
  RUSTFS_CONSOLE_URL: z.url(),
  RUSTFS_REGION: z.string().min(1),
  RUSTFS_BUCKET: z.string().min(1),
  RUSTFS_FORCE_PATH_STYLE: z.enum(['true', 'false']),

  // Ollama AI
  OLLAMA_BASE_URL: z.url(),
  EMBEDDING_MODEL: z.string().min(1),
  LANGUAGE_MODEL: z.string().min(1),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(768),
  EMBEDDING_BATCH_SIZE: z.coerce.number().int().positive().default(16),
  EMBEDDING_MAX_CHUNK_CHARS: z.coerce.number().int().positive().default(1500),
  EMBEDDING_CHUNK_OVERLAP_CHARS: z.coerce.number().int().min(0).default(200),

  // API Server
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  BULL_BOARD_USERNAME: z.string().min(1).optional(),
  BULL_BOARD_PASSWORD: z.string().min(16).optional(),

  // Frontend URL for CORS
  FRONTEND_URL: z.url(),

  // JWT for auth
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRATION: z.string().min(1),
});
