import { Router } from 'express';
import { query, withTransaction } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import type { AuthenticatedRequest } from '../types';
import { paymentSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

router.get('/', requireRoles('admin', 'staff', 'learner'), async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.user!.role === 'learner') {
      const result = await query(
        `SELECT p.*
         FROM payments p
         JOIN learners l ON l.id = p.learner_id
         WHERE l.user_id = $1 OR LOWER(l.email) = LOWER($2)
         ORDER BY p.payment_date DESC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    const result = await query(
      `SELECT p.*, l.name AS learner_name
       FROM payments p
       JOIN learners l ON l.id = p.learner_id
       ORDER BY p.payment_date DESC, p.created_at DESC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'staff'), async (req, res, next) => {
  try {
    const parsed = paymentSchema.parse(req.body);
    const created = await withTransaction(async (client) => {
      const learnerRes = await client.query<{ id: string; total_fee: string; amount_paid: string; training_permission_manual_override: boolean; training_access: string }>(
        `SELECT id, total_fee, amount_paid, training_permission_manual_override, training_access
         FROM learners WHERE id = $1 FOR UPDATE`,
        [parsed.learnerId]
      );
      const learner = learnerRes.rows[0];
      if (!learner) {
        throw new HttpError(404, 'Learner not found.');
      }

      const nextPaid = Number(learner.amount_paid) + parsed.amountPaid;
      const totalFee = Number(learner.total_fee) || parsed.totalFee;
      const payStatus =
        nextPaid <= 0 ? 'Pending' : nextPaid >= totalFee ? 'Paid' : 'Partial';
      const txStatus =
        parsed.amountPaid >= parsed.totalFee ? 'Paid' : 'Partial';

      const payRes = await client.query(
        `INSERT INTO payments (
           learner_id, course_id, course_name, total_fee, amount_paid, method, status, refund_status, notes
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,'None',$8)
         RETURNING *`,
        [
          parsed.learnerId,
          parsed.courseId ?? null,
          parsed.courseName,
          parsed.totalFee,
          parsed.amountPaid,
          parsed.method,
          txStatus,
          parsed.notes,
        ]
      );

      await client.query(
        `UPDATE learners
         SET amount_paid = $1,
             payment_status = $2
         WHERE id = $3`,
        [nextPaid, payStatus, parsed.learnerId]
      );

      return payRes.rows[0];
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/refund', requireRoles('admin', 'staff'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const action = (req.body as { action?: 'request' | 'approve' }).action;
    if (action === 'approve' && req.user!.role !== 'admin') {
      throw new HttpError(403, 'Only Admin can approve and process refunds.');
    }

    const updated = await withTransaction(async (client) => {
      const existing = await client.query<{ id: string; learner_id: string; amount_paid: string; status: string }>(
        `SELECT id, learner_id, amount_paid, status FROM payments WHERE id = $1 FOR UPDATE`,
        [req.params.id]
      );
      const payment = existing.rows[0];
      if (!payment) {
        throw new HttpError(404, 'Payment record not found.');
      }

      if (action === 'approve') {
        const payRes = await client.query(
          `UPDATE payments SET status = 'Refunded', refund_status = 'Processed' WHERE id = $1 RETURNING *`,
          [req.params.id]
        );
        if (payment.status !== 'Refunded') {
          const learnerRes = await client.query<{ amount_paid: string; total_fee: string }>(
            `SELECT amount_paid, total_fee FROM learners WHERE id = $1 FOR UPDATE`,
            [payment.learner_id]
          );
          const lrn = learnerRes.rows[0];
          if (lrn) {
            const nextPaid = Math.max(0, Number(lrn.amount_paid) - Number(payment.amount_paid));
            const nextStatus =
              nextPaid <= 0
                ? 'Pending'
                : nextPaid >= Number(lrn.total_fee)
                  ? 'Paid'
                  : 'Partial';
            await client.query(
              `UPDATE learners SET amount_paid = $1, payment_status = $2 WHERE id = $3`,
              [nextPaid, nextStatus, payment.learner_id]
            );
          }
        }
        return payRes.rows[0];
      }

      const reqRes = await client.query(
        `UPDATE payments SET refund_status = 'Requested' WHERE id = $1 RETURNING *`,
        [req.params.id]
      );
      return reqRes.rows[0];
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
