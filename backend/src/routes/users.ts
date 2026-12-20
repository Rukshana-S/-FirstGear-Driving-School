import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { Router } from 'express';
import { query, withTransaction } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import {
  createPasswordSetupToken,
  dispatchAccountSetupEmail,
} from '../services/passwordSetupService';
import type { AuthenticatedRequest } from '../types';
import { createUserSchema, updateUserSchema } from '../validators/schemas';

const router = Router();

router.use(requireAuth);

router.get('/', requireRoles('admin'), async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id, name, email, role, phone, status, created_at
       FROM users
       ORDER BY created_at DESC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = createUserSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(parsed.password || 'FirstGear@2026', 10);

    const { user, rawToken } = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, email, role, phone, status, created_at`,
        [
          parsed.name,
          parsed.email.toLowerCase(),
          parsed.password
            ? passwordHash
            : await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10),
          parsed.role,
          parsed.phone,
          parsed.status || 'Active',
        ]
      );
      const created = inserted.rows[0];

      let setupToken: string | null = null;
      if (parsed.role === 'instructor') {
        await client.query(
          `INSERT INTO instructors (user_id, name, email, phone, status)
           VALUES ($1, $2, $3, $4, 'Active')
           ON CONFLICT (email) DO UPDATE SET user_id = EXCLUDED.user_id`,
          [created.id, created.name, created.email, created.phone]
        );
        setupToken = await createPasswordSetupToken(client, created.id);
      } else if (parsed.role === 'learner' && !parsed.password) {
        setupToken = await createPasswordSetupToken(client, created.id);
      }
      return { user: created, rawToken: setupToken };
    });

    let emailSent = false;
    let emailMessage: string | undefined;
    if (rawToken) {
      const emailResult = await dispatchAccountSetupEmail({
        email: user.email,
        name: user.name,
        roleLabel: user.role === 'learner' ? 'Learner' : 'Instructor',
        rawToken,
      });
      emailSent = emailResult.sent;
      emailMessage = emailResult.sent
        ? `Password setup email sent to ${user.email}.`
        : emailResult.reason;
    }

    res.status(201).json({
      success: true,
      data: user,
      ...(rawToken ? { emailSent, emailMessage } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireRoles('admin'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const targetId = req.params.id;
    const parsed = updateUserSchema.parse(req.body);

    const existingRes = await query<{ id: string; role: string; status: string }>(
      `SELECT id, role, status FROM users WHERE id = $1 LIMIT 1`,
      [targetId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new HttpError(404, 'User not found.');
    }

    // Enforce Admin protection rules
    if (existing.role === 'admin') {
      if (parsed.role && parsed.role !== 'admin') {
        throw new HttpError(403, 'Admin role cannot be changed.');
      }
      if (parsed.status && parsed.status !== existing.status) {
        throw new HttpError(403, 'Admin accounts cannot be deactivated or altered.');
      }
    }

    const updated = await query(
      `UPDATE users
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           phone = COALESCE($3, phone),
           role = COALESCE($4, role),
           status = COALESCE($5, status),
           updated_at = NOW()
       WHERE id = $6
       RETURNING id, name, email, role, phone, status, created_at`,
      [
        parsed.name ?? null,
        parsed.email ? parsed.email.toLowerCase() : null,
        parsed.phone ?? null,
        parsed.role ?? null,
        parsed.status ?? null,
        targetId,
      ]
    );

    res.json({ success: true, data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
