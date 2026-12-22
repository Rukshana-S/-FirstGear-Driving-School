import bcrypt from 'bcrypt';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/database';
import { env } from '../config/env';
import { requireAuth, signAuthToken } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { hashSetupToken } from '../services/passwordSetupService';
import type { AuthenticatedRequest, Role } from '../types';
import { loginSchema, registerAdminSchema } from '../validators/schemas';

const router = Router();

interface DbUserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  phone: string;
  status: string;
}

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const email = parsed.email.toLowerCase();

    const result = await query<DbUserRow>(
      `SELECT id, name, email, password_hash, role, phone, status
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email]
    );

    const user = result.rows[0];
    if (!user) {
      throw new HttpError(401, 'Invalid email or password.');
    }
    if (user.status !== 'Active') {
      throw new HttpError(403, 'This account is inactive. Contact an administrator.');
    }

    const passwordMatches = await bcrypt.compare(parsed.password, user.password_hash);
    if (!passwordMatches) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

const DEMO_EMAIL_BY_ROLE: Record<Role, string> = {
  admin: 'admin@firstgear.com',
  staff: 'staff@firstgear.com',
  instructor: 'david.miller@firstgear.com',
  learner: 'priya.sharma@firstgear.com',
};

const demoLoginSchema = z.object({
  role: z.enum(['admin', 'staff', 'instructor', 'learner']),
});

router.post('/demo-login', async (req, res, next) => {
  try {
    if (!env.demoLoginEnabled) {
      throw new HttpError(403, 'Demo login is disabled in this environment.');
    }

    const parsed = demoLoginSchema.parse(req.body);
    const demoEmail = DEMO_EMAIL_BY_ROLE[parsed.role];

    const result = await query<Omit<DbUserRow, 'password_hash'>>(
      `SELECT id, name, email, role, phone, status
       FROM users
       WHERE LOWER(email) = $1 AND role = $2
       LIMIT 1`,
      [demoEmail.toLowerCase(), parsed.role]
    );

    const user = result.rows[0];
    if (!user) {
      throw new HttpError(404, `Configured ${parsed.role} demo account was not found.`);
    }
    if (user.status !== 'Active') {
      throw new HttpError(403, `Configured ${parsed.role} demo account is inactive.`);
    }

    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await query<Omit<DbUserRow, 'password_hash'>>(
      `SELECT id, name, email, role, phone, status
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.user!.userId]
    );

    const user = result.rows[0];
    if (!user) {
      throw new HttpError(404, 'User account not found.');
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Restricted initial Admin setup: only permitted if no Admin account exists yet
router.post('/register-admin', async (req, res, next) => {
  try {
    const parsed = registerAdminSchema.parse(req.body);
    const existingAdmin = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users WHERE role = 'admin'`
    );
    if (Number(existingAdmin.rows[0]?.count || 0) > 0) {
      throw new HttpError(
        403,
        'Public Admin registration is disabled because an Admin account already exists.'
      );
    }

    const passwordHash = await bcrypt.hash(parsed.password, 10);
    const inserted = await query<Omit<DbUserRow, 'password_hash'>>(
      `INSERT INTO users (name, email, password_hash, role, phone, status)
       VALUES ($1, $2, $3, 'admin', $4, 'Active')
       RETURNING id, name, email, role, phone, status`,
      [parsed.name, parsed.email.toLowerCase(), passwordHash, parsed.phone]
    );

    const user = inserted.rows[0];
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    });

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

const setupPasswordSchema = z.object({
  token: z.string().trim().min(16),
  password: z.string().min(8).max(100),
});

router.post('/setup-password', async (req, res, next) => {
  try {
    const parsed = setupPasswordSchema.parse(req.body);
    const tokenHash = hashSetupToken(parsed.token);
    const passwordHash = await bcrypt.hash(parsed.password, 10);

    await withTransaction(async (client) => {
      const tokenRes = await client.query<{ id: string; user_id: string }>(
        `SELECT id, user_id
         FROM password_setup_tokens
         WHERE token_hash = $1
           AND used_at IS NULL
           AND expires_at > NOW()
         LIMIT 1
         FOR UPDATE`,
        [tokenHash]
      );
      const tokenRow = tokenRes.rows[0];
      if (!tokenRow) {
        throw new HttpError(400, 'This password setup link is invalid or has expired.');
      }

      await client.query(
        `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
        [passwordHash, tokenRow.user_id]
      );

      await client.query(
        `UPDATE password_setup_tokens SET used_at = NOW() WHERE id = $1`,
        [tokenRow.id]
      );
    });

    res.json({
      success: true,
      message: 'Password has been set successfully. You can now sign in.',
    });
  } catch (err) {
    next(err);
  }
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(100),
});

router.patch('/change-password', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = changePasswordSchema.parse(req.body);
    const userRes = await query<{ id: string; password_hash: string }>(
      `SELECT id, password_hash FROM users WHERE id = $1 LIMIT 1`,
      [req.user!.userId]
    );
    const dbUser = userRes.rows[0];
    if (!dbUser) {
      throw new HttpError(404, 'User account not found.');
    }
    const matches = await bcrypt.compare(parsed.currentPassword, dbUser.password_hash);
    if (!matches) {
      throw new HttpError(400, 'Current password is incorrect.');
    }
    const newHash = await bcrypt.hash(parsed.newPassword, 10);
    await query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [
      newHash,
      dbUser.id,
    ]);
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
