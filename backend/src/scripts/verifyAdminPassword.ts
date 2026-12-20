import bcrypt from 'bcrypt';
import { closeDatabase, pool } from '../config/database';

async function verifyAdminPassword(): Promise<void> {
  try {
    const res = await pool.query<{
      id: string;
      email: string;
      role: string;
      status: string;
      password_hash: string;
    }>(
      `SELECT id, email, role, status, password_hash
       FROM users
       WHERE LOWER(email) = 'admin@firstgear.com'
       LIMIT 1`
    );

    const admin = res.rows[0];
    if (!admin) {
      console.log('[VERIFY] Admin account not found in public.users.');
      return;
    }

    const matches = await bcrypt.compare('Password123!', admin.password_hash);
    console.log('[VERIFY] Account found:', admin.email);
    console.log('[VERIFY] Role:', admin.role);
    console.log('[VERIFY] Status:', admin.status);
    console.log('[VERIFY] bcrypt.compare result:', matches);
  } catch (err) {
    console.error(
      '[VERIFY] Error:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
}

void verifyAdminPassword();
