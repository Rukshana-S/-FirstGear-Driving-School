import { closeDatabase, pool } from '../config/database';

async function inspectSchema(): Promise<void> {
  try {
    const res = await pool.query<{
      table_name: string;
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>(
      `SELECT table_name, column_name, data_type, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public'
       ORDER BY table_name, ordinal_position`
    );

    const grouped: Record<string, string[]> = {};
    for (const r of res.rows) {
      if (!grouped[r.table_name]) grouped[r.table_name] = [];
      grouped[r.table_name].push(
        `${r.column_name} (${r.data_type}, ${r.is_nullable === 'YES' ? 'NULL' : 'NOT NULL'})`
      );
    }

    for (const [table, cols] of Object.entries(grouped)) {
      console.log(`\n[${table}] (${cols.length} cols)`);
      for (const c of cols) console.log(`  - ${c}`);
    }
  } finally {
    await closeDatabase();
  }
}

void inspectSchema();
