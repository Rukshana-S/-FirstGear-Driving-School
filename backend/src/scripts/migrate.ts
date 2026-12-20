import fs from 'fs';
import path from 'path';
import { closeDatabase, initializeDatabase, pool } from '../config/database';

async function runMigrations(): Promise<void> {
  await initializeDatabase();
  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    for (const file of files) {
      const version = file.replace(/\.sql$/, '');
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      await client.query('BEGIN');
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
        [version]
      );
      await client.query('COMMIT');
      console.log(`[MIGRATE] Applied migration: ${file}`);
    }
    console.log('[MIGRATE] All migrations completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await closeDatabase();
  }
}

runMigrations().catch((err) => {
  console.error('[MIGRATE] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
