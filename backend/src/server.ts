import { createApp } from './app';
import { closeDatabase, initializeDatabase } from './config/database';
import { env } from './config/env';

async function startServer(): Promise<void> {
  try {
    await initializeDatabase();
    console.log('[DB] PostgreSQL connection pool initialized.');
  } catch (err) {
    console.error(
      '[DB] Could not connect to PostgreSQL on startup:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(
      `[API] FirstGear backend listening on port ${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[API] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void startServer();
