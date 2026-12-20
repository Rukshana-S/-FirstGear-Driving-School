import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import type { AuthenticatedRequest } from '../types';

const router = Router();
router.use(requireAuth);

const lessonRecordSchema = z.object({
  bookingId: z.string().uuid(),
  learnerId: z.string().uuid(),
  topics: z.string().trim().min(1).max(1000),
  skillScores: z.record(z.string(), z.number().min(0).max(100)).optional().default({}),
  remarks: z.string().trim().max(1000).optional().default(''),
  rating: z.number().int().min(1).max(5),
});

router.get('/', requireRoles('admin', 'instructor', 'learner'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const role = req.user!.role;
    const base = `
      SELECT lr.*, i.name AS instructor_name, l.name AS learner_name
      FROM lesson_records lr
      JOIN instructors i ON i.id = lr.instructor_id
      JOIN learners l ON l.id = lr.learner_id
    `;
    if (role === 'instructor') {
      const result = await query(
        `${base} WHERE i.user_id = $1 OR LOWER(i.email) = LOWER($2) ORDER BY lr.created_at DESC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }
    if (role === 'learner') {
      const result = await query(
        `${base} WHERE l.user_id = $1 OR LOWER(l.email) = LOWER($2) ORDER BY lr.created_at DESC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }
    const result = await query(`${base} ORDER BY lr.created_at DESC`);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'instructor'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = lessonRecordSchema.parse(req.body);
    let instructorId: string | null = null;

    if (req.user!.role === 'instructor') {
      const insRes = await query<{ id: string }>(
        `SELECT id FROM instructors WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
        [req.user!.userId, req.user!.email]
      );
      instructorId = insRes.rows[0]?.id ?? null;
      if (!instructorId) {
        throw new HttpError(404, 'Instructor profile not found.');
      }
    } else {
      const bkgRes = await query<{ instructor_id: string }>(
        `SELECT instructor_id FROM bookings WHERE id = $1 LIMIT 1`,
        [parsed.bookingId]
      );
      instructorId = bkgRes.rows[0]?.instructor_id ?? null;
      if (!instructorId) {
        throw new HttpError(404, 'Booking not found.');
      }
    }

    const result = await query(
      `INSERT INTO lesson_records (booking_id, instructor_id, learner_id, topics, skill_scores, remarks, rating)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (booking_id) DO UPDATE
         SET topics = EXCLUDED.topics,
             skill_scores = EXCLUDED.skill_scores,
             remarks = EXCLUDED.remarks,
             rating = EXCLUDED.rating
       RETURNING *`,
      [
        parsed.bookingId,
        instructorId,
        parsed.learnerId,
        parsed.topics,
        JSON.stringify(parsed.skillScores),
        parsed.remarks,
        parsed.rating,
      ]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
