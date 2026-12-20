import { closeDatabase, pool } from '../config/database';

const TABLES = [
  'users',
  'learners',
  'instructors',
  'courses',
  'bookings',
  'attendance_records',
  'leave_requests',
  'licence_records',
  'maintenance_records',
  'payments',
  'vehicles',
  'vehicle_documents',
  'schema_migrations',
];

async function auditDb(): Promise<void> {
  try {
    for (const table of TABLES) {
      const res = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM ${table}`
      );
      console.log(`[DB AUDIT] ${table}: ${res.rows[0]?.count ?? '0'}`);
    }
  } finally {
    await closeDatabase();
  }
}

void auditDb();
