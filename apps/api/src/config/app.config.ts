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
  cloudinary: {
    cloud: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    secretKey: process.env.CLOUDINARY_API_SECRET,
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

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),

  // Ollama AI
  OLLAMA_BASE_URL: z.url(),
  EMBEDDING_MODEL: z.string().min(1),
  LANGUAGE_MODEL: z.string().min(1),

  //Frontend url for cors
  FRONTEND_URL: z.url(),

  //JWT for auth
  JWT_SECRET: z.string(),
  JWT_EXPIRATION: z.string(),
});
