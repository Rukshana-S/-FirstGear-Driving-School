import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

interface EnvConfig {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  db: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
  };
  jwtSecret: string;
  clientUrl: string;
  demoLoginEnabled: boolean;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
  } | null;
}

function validateEnv(): EnvConfig {
  const required = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'] as const;
  const missing = required.filter(
    (key) => !process.env[key] || process.env[key]!.trim() === ''
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required backend environment variables: ${missing.join(', ')}. ` +
      'Configure them in backend/.env using backend/.env.example as a template.'
    );
  }

  const rawNodeEnv = process.env.NODE_ENV || 'development';
  const nodeEnv =
    rawNodeEnv === 'production' || rawNodeEnv === 'test'
      ? rawNodeEnv
      : 'development';

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('Invalid PORT environment variable.');
  }

  const dbPort = Number(process.env.DB_PORT);
  if (!Number.isInteger(dbPort) || dbPort <= 0 || dbPort > 65535) {
    throw new Error('Invalid DB_PORT environment variable.');
  }

  return {
    nodeEnv,
    port,
    db: {
      host: process.env.DB_HOST!.trim(),
      port: dbPort,
      database: process.env.DB_NAME!.trim(),
      user: process.env.DB_USER!.trim(),
      password: process.env.DB_PASSWORD!,
    },
    jwtSecret: (process.env.JWT_SECRET || '').trim(),
    clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').trim(),
    demoLoginEnabled:
      nodeEnv !== 'production' && process.env.DEMO_LOGIN_ENABLED === 'true',
    smtp:
      process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
        ? {
          host: process.env.SMTP_HOST.trim(),
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === 'true',
          user: process.env.SMTP_USER.trim(),
          pass: process.env.SMTP_PASS,
          from: (
            process.env.SMTP_FROM || `FirstGear Driving School <${process.env.SMTP_USER.trim()}>`
          ).trim(),
        }
        : null,
  };
}

export const env = validateEnv();
