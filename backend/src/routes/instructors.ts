import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import {
  createPasswordSetupToken,
  dispatchAccountSetupEmail,
} from '../services/passwordSetupService';
import { instructorSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

router.get('/me', requireRoles('instructor'), async (req, res, next) => {
  try {
    const authReq = req as import('../types').AuthenticatedRequest;
    const result = await query(
      `SELECT * FROM instructors WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
      [authReq.user!.userId, authReq.user!.email]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, 'Instructor profile not found.');
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/me', requireRoles('instructor'), async (req, res, next) => {
  try {
    const authReq = req as import('../types').AuthenticatedRequest;
    const parsed = instructorSchema
      .pick({ phone: true, gender: true, availabilityDays: true })
      .extend({ qualification: z.string().trim().max(150).optional() })
      .partial()
      .parse(req.body);

    const updated = await withTransaction(async (client) => {
      const insRes = await client.query(
        `UPDATE instructors
         SET phone = COALESCE($1, phone),
             gender = COALESCE($2, gender),
             qualification = COALESCE($3, qualification),
             availability_days = COALESCE($4, availability_days)
         WHERE user_id = $5 OR LOWER(email) = LOWER($6)
         RETURNING *`,
        [
          parsed.phone ?? null,
          parsed.gender ?? null,
          parsed.qualification ?? null,
          parsed.availabilityDays ?? null,
          authReq.user!.userId,
          authReq.user!.email,
        ]
      );
      if (!insRes.rows[0]) {
        throw new HttpError(404, 'Instructor profile not found.');
      }
      if (parsed.phone) {
        await client.query(`UPDATE users SET phone = $1, updated_at = NOW() WHERE id = $2`, [
          parsed.phone,
          authReq.user!.userId,
        ]);
      }
      return insRes.rows[0];
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT i.*,
              COALESCE(b_stats.lessons_count, 0)::int AS lessons_count,
              CASE
                WHEN COALESCE(a_stats.total_marked, 0) = 0 THEN NULL
                ELSE ROUND((a_stats.present_count::numeric / a_stats.total_marked) * 100)::int
              END AS computed_attendance_rate
       FROM instructors i
       LEFT JOIN (
         SELECT instructor_id, COUNT(*)::int AS lessons_count
         FROM bookings
         WHERE status <> 'Cancelled'
         GROUP BY instructor_id
       ) b_stats ON b_stats.instructor_id = i.id
       LEFT JOIN (
         SELECT instructor_id,
                COUNT(*)::int AS total_marked,
                COUNT(*) FILTER (WHERE status IN ('PRESENT', 'LATE'))::int AS present_count
         FROM attendance_records
         GROUP BY instructor_id
       ) a_stats ON a_stats.instructor_id = i.id
       ORDER BY i.created_at DESC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = instructorSchema.parse(req.body);
    const email = parsed.email.toLowerCase();

    const { created, rawToken } = await withTransaction(async (client) => {
      const placeholderHash = await bcrypt.hash(
        crypto.randomBytes(24).toString('hex'),
        10
      );
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'instructor', $4, 'Active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [parsed.name, email, placeholderHash, parsed.phone]
      );

      const insRes = await client.query(
        `INSERT INTO instructors (
           user_id, name, email, phone, gender, licence_number, courses, availability_days, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          userRes.rows[0].id,
          parsed.name,
          email,
          parsed.phone,
          parsed.gender,
          parsed.licenceNumber,
          parsed.courses,
          parsed.availabilityDays,
          parsed.status,
        ]
      );

      const token = await createPasswordSetupToken(client, userRes.rows[0].id);
      return { created: insRes.rows[0], rawToken: token };
    });

    const emailResult = await dispatchAccountSetupEmail({
      email,
      name: parsed.name,
      roleLabel: 'Instructor',
      rawToken,
    });

    res.status(201).json({
      success: true,
      data: created,
      emailSent: emailResult.sent,
      emailMessage: emailResult.sent
        ? `Password setup email sent to ${email}.`
        : emailResult.reason,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = instructorSchema.partial().parse(req.body);
    const result = await query(
      `UPDATE instructors
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           phone = COALESCE($3, phone),
           gender = COALESCE($4, gender),
           licence_number = COALESCE($5, licence_number),
           courses = COALESCE($6, courses),
           availability_days = COALESCE($7, availability_days),
           status = COALESCE($8, status)
       WHERE id = $9
       RETURNING *`,
      [
        parsed.name ?? null,
        parsed.email ? parsed.email.toLowerCase() : null,
        parsed.phone ?? null,
        parsed.gender ?? null,
        parsed.licenceNumber ?? null,
        parsed.courses ?? null,
        parsed.availabilityDays ?? null,
        parsed.status ?? null,
        req.params.id,
      ]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, 'Instructor not found.');
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
