import { Router } from 'express';
import { query } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import type { AuthenticatedRequest } from '../types';
import { leaveRequestSchema, leaveReviewSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const role = req.user!.role;

    if (role === 'admin') {
      const result = await query(
        `SELECT lr.*, u.name AS requester_name, u.email AS requester_email
         FROM leave_requests lr
         JOIN users u ON u.id = lr.requester_id
         ORDER BY lr.created_at DESC`
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    if (role === 'instructor') {
      const insRes = await query<{ id: string }>(
        `SELECT id FROM instructors WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
        [req.user!.userId, req.user!.email]
      );
      const instructorId = insRes.rows[0]?.id ?? null;

      const result = await query(
        `SELECT lr.*, u.name AS requester_name, u.email AS requester_email
         FROM leave_requests lr
         JOIN users u ON u.id = lr.requester_id
         WHERE lr.requester_id = $1
            OR (lr.requester_role = 'learner' AND lr.assigned_instructor_id = $2)
         ORDER BY lr.created_at DESC`,
        [req.user!.userId, instructorId]
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    // Staff & Learner see their own requests
    const result = await query(
      `SELECT lr.*, u.name AS requester_name, u.email AS requester_email
       FROM leave_requests lr
       JOIN users u ON u.id = lr.requester_id
       WHERE lr.requester_id = $1
       ORDER BY lr.created_at DESC`,
      [req.user!.userId]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('staff', 'instructor', 'learner'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = leaveRequestSchema.parse(req.body);
    if (parsed.toDate < parsed.fromDate) {
      throw new HttpError(400, 'Leave end date must be on or after start date.');
    }

    let assignedInstructorId: string | null = null;
    if (req.user!.role === 'learner') {
      const lrnRes = await query<{ primary_instructor_id: string | null }>(
        `SELECT primary_instructor_id FROM learners WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
        [req.user!.userId, req.user!.email]
      );
      assignedInstructorId = lrnRes.rows[0]?.primary_instructor_id ?? null;
    }

    const result = await query(
      `INSERT INTO leave_requests (
         requester_id, requester_role, assigned_instructor_id, from_date, to_date, reason, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'Pending')
       RETURNING *`,
      [
        req.user!.userId,
        req.user!.role,
        assignedInstructorId,
        parsed.fromDate,
        parsed.toDate,
        parsed.reason,
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/review', requireRoles('admin', 'instructor'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = leaveReviewSchema.parse(req.body);
    if (parsed.status === 'Rejected' && !parsed.reviewReason.trim()) {
      throw new HttpError(400, 'A rejection reason is required.');
    }

    const existingRes = await query<{
      id: string;
      requester_role: string;
      assigned_instructor_id: string | null;
    }>(
      `SELECT id, requester_role, assigned_instructor_id FROM leave_requests WHERE id = $1 LIMIT 1`,
      [req.params.id]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new HttpError(404, 'Leave request not found.');
    }

    if (req.user!.role === 'instructor') {
      if (existing.requester_role !== 'learner') {
        throw new HttpError(403, 'Instructors can only review learner absence requests.');
      }
      const insRes = await query<{ id: string }>(
        `SELECT id FROM instructors WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
        [req.user!.userId, req.user!.email]
      );
      if (!insRes.rows[0] || insRes.rows[0].id !== existing.assigned_instructor_id) {
        throw new HttpError(403, 'You can only review absence requests for your assigned learners.');
      }
    }

    const updated = await query(
      `UPDATE leave_requests
       SET status = $1,
           reviewed_by = $2,
           review_reason = $3,
           reviewed_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [parsed.status, req.user!.userId, parsed.reviewReason, req.params.id]
    );
    res.json({ success: true, data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
