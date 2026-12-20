import { closeDatabase, pool } from '../config/database';

async function testDbConnection(): Promise<void> {
  try {
    const result = await pool.query<{ current_database: string; current_schema: string; now: string }>(
      'SELECT current_database(), current_schema(), NOW() AS now'
    );
    const row = result.rows[0];
    console.log('[DB TEST] Connected database:', row?.current_database);
    console.log('[DB TEST] Active schema:', row?.current_schema);
    console.log('[DB TEST] Server timestamp:', row?.now);

    const tablesRes = await pool.query<{ tablename: string }>(
      'SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY tablename'
    );
    console.log(
      '[DB TEST] Tables in schema:',
      tablesRes.rows.map((r) => r.tablename).join(', ') || '(none)'
    );

    const hasUsers = tablesRes.rows.some((r) => r.tablename === 'users');
    if (hasUsers) {
      const countRes = await pool.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM users'
      );
      console.log('[DB TEST] Rows in users table:', countRes.rows[0]?.count ?? '0');
    }

    if (row?.current_database !== 'firstgear') {
      console.warn(
        `[DB TEST] Warning: Expected database "firstgear" but connected to "${row?.current_database}".`
      );
      process.exitCode = 1;
    } else {
      console.log('[DB TEST] Success: PostgreSQL connection to "firstgear" verified.');
    }
  } catch (err) {
    console.error(
      '[DB TEST] Failed to connect to PostgreSQL:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
}

void testDbConnection();
