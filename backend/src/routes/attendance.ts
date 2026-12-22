import { Router } from 'express';
import { query } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import type { AuthenticatedRequest } from '../types';
import { attendanceSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

// Staff is explicitly denied access to Attendance
router.get('/', requireRoles('admin', 'instructor', 'learner'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const role = req.user!.role;
    if (role === 'learner') {
      const result = await query(
        `SELECT a.*
         FROM attendance_records a
         JOIN learners l ON l.id = a.learner_id
         WHERE a.attendance_scope = 'LEARNER'
           AND (l.user_id = $1 OR LOWER(l.email) = LOWER($2))
         ORDER BY a.attendance_date DESC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    if (role === 'instructor') {
      const result = await query(
        `SELECT a.*
         FROM attendance_records a
         JOIN instructors i ON i.id = a.instructor_id
         WHERE a.attendance_scope = 'LEARNER'
           AND (i.user_id = $1 OR LOWER(i.email) = LOWER($2))
         ORDER BY a.attendance_date DESC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    const result = await query(
      `SELECT * FROM attendance_records ORDER BY attendance_date DESC, created_at DESC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'instructor'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = attendanceSchema.parse(req.body);
    if (req.user!.role === 'instructor') {
      if (parsed.attendanceScope !== 'LEARNER' || (!parsed.bookingId && !parsed.learnerId)) {
        throw new HttpError(
          403,
          'Instructors can only mark learner lesson attendance for an assigned booking or allocated learner.'
        );
      }
      if (parsed.bookingId) {
        const bookingCheck = await query(
          `SELECT b.id
           FROM bookings b
           JOIN instructors i ON i.id = b.instructor_id
           WHERE b.id = $1 AND (i.user_id = $2 OR LOWER(i.email) = LOWER($3))
           LIMIT 1`,
          [parsed.bookingId, req.user!.userId, req.user!.email]
        );
        if (!bookingCheck.rows[0]) {
          throw new HttpError(403, 'You can only mark attendance for your own assigned bookings.');
        }
      } else if (parsed.learnerId) {
        const learnerCheck = await query(
          `SELECT l.id
           FROM learners l
           JOIN instructors i ON i.id = l.primary_instructor_id
           WHERE l.id = $1 AND (i.user_id = $2 OR LOWER(i.email) = LOWER($3))
           UNION
           SELECT b.learner_id AS id
           FROM bookings b
           JOIN instructors i ON i.id = b.instructor_id
           WHERE b.learner_id = $1 AND (i.user_id = $2 OR LOWER(i.email) = LOWER($3))
           LIMIT 1`,
          [parsed.learnerId, req.user!.userId, req.user!.email]
        );
        if (!learnerCheck.rows[0]) {
          throw new HttpError(403, 'You can only mark attendance for your own allocated learners.');
        }
      }
    }

    const result = await query(
      `INSERT INTO attendance_records (
         booking_id, learner_id, instructor_id, user_id,
         attendance_scope, attendance_date, status, remarks, marked_by
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        parsed.bookingId ?? null,
        parsed.learnerId ?? null,
        parsed.instructorId ?? null,
        parsed.userId ?? null,
        parsed.attendanceScope,
        parsed.attendanceDate,
        parsed.status,
        parsed.remarks,
        req.user!.userId,
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
