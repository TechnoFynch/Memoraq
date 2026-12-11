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
    port: process.env.REDIS_PORT,
  },
  mailpit: {
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    user: process.env.SMTP_USER,
    password: process.env.SMTP_PASSWORD,
    from: process.env.SMTP_FROM,
  },
  docling: {
    uri: process.env.DOCLING_BASE_URL,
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

  // Frontend URL for CORS
  FRONTEND_URL: z.url(),

  // JWT for auth
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRATION: z.string().min(1),
});
