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
import { learnerSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const role = req.user!.role;

    if (role === 'learner') {
      const own = await query(
        `SELECT * FROM learners WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: own.rows });
      return;
    }

    if (role === 'instructor') {
      const insRes = await query<{ id: string }>(
        `SELECT id FROM instructors WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
        [req.user!.userId, req.user!.email]
      );
      const instructorId = insRes.rows[0]?.id;
      if (!instructorId) {
        res.json({ success: true, data: [] });
        return;
      }
      const assigned = await query(
        `SELECT DISTINCT l.*
         FROM learners l
         LEFT JOIN bookings b ON b.learner_id = l.id
         WHERE l.primary_instructor_id = $1 OR b.instructor_id = $1
         ORDER BY l.created_at DESC`,
        [instructorId]
      );
      res.json({ success: true, data: assigned.rows });
      return;
    }

    const result = await query(`SELECT * FROM learners ORDER BY created_at DESC`);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await query(
      `SELECT * FROM learners WHERE id = $1 LIMIT 1`,
      [req.params.id]
    );
    const learner = result.rows[0];
    if (!learner) {
      throw new HttpError(404, 'Learner not found.');
    }

    if (
      req.user!.role === 'learner' &&
      learner.user_id !== req.user!.userId &&
      learner.email.toLowerCase() !== req.user!.email.toLowerCase()
    ) {
      throw new HttpError(403, 'You can only view your own learner profile.');
    }

    res.json({ success: true, data: learner });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'staff'), async (req, res, next) => {
  try {
    const parsed = learnerSchema.parse(req.body);
    const email = parsed.email.toLowerCase();

    const { created, rawToken } = await withTransaction(async (client) => {
      const placeholderHash = await bcrypt.hash(
        crypto.randomBytes(24).toString('hex'),
        10
      );
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, phone, status)
         VALUES ($1, $2, $3, 'learner', $4, 'Active')
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [parsed.name, email, placeholderHash, parsed.phone]
      );

      const learnerRes = await client.query(
        `INSERT INTO learners (
           user_id, name, email, phone, address,
           emergency_contact_name, emergency_contact_relation, emergency_contact_phone,
           course_id, course_name, total_lessons, lessons_completed,
           total_fee, amount_paid, payment_status, licence_status,
           training_access, training_permission_manual_override, account_status,
           licence_number, test_date, training_preferences, primary_instructor_id
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
         RETURNING *`,
        [
          userRes.rows[0].id,
          parsed.name,
          email,
          parsed.phone,
          parsed.address,
          parsed.emergencyContactName,
          parsed.emergencyContactRelation,
          parsed.emergencyContactPhone,
          parsed.courseId ?? null,
          parsed.courseName,
          parsed.totalLessons ?? 10,
          parsed.lessonsCompleted ?? 0,
          parsed.totalFee ?? 0,
          parsed.amountPaid ?? 0,
          parsed.paymentStatus ?? 'Pending',
          parsed.licenceStatus ?? 'Not Applied',
          parsed.trainingAccess ?? 'On Hold',
          parsed.trainingPermissionManualOverride ?? false,
          parsed.accountStatus ?? 'Active',
          parsed.licenceNumber,
          parsed.testDate || null,
          parsed.trainingPreferences ? JSON.stringify(parsed.trainingPreferences) : null,
          parsed.primaryInstructorId ?? null,
        ]
      );

      const token = await createPasswordSetupToken(client, userRes.rows[0].id);
      return { created: learnerRes.rows[0], rawToken: token };
    });

    const emailResult = await dispatchAccountSetupEmail({
      email,
      name: parsed.name,
      roleLabel: 'Learner',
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

router.put('/:id', requireRoles('admin', 'staff'), async (req, res, next) => {
  try {
    const parsed = learnerSchema.partial().parse(req.body);
    const result = await query(
      `UPDATE learners
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           phone = COALESCE($3, phone),
           address = COALESCE($4, address),
           course_name = COALESCE($5, course_name),
           payment_status = COALESCE($6, payment_status),
           licence_status = COALESCE($7, licence_status),
           account_status = COALESCE($8, account_status),
           primary_instructor_id = COALESCE($9, primary_instructor_id),
           training_preferences = COALESCE($10, training_preferences),
           lessons_completed = COALESCE($11, lessons_completed),
           total_lessons = COALESCE($12, total_lessons),
           total_fee = COALESCE($13, total_fee),
           amount_paid = COALESCE($14, amount_paid),
           licence_number = COALESCE($15, licence_number),
           test_date = COALESCE($16, test_date),
           emergency_contact_name = COALESCE($17, emergency_contact_name),
           emergency_contact_relation = COALESCE($18, emergency_contact_relation),
           emergency_contact_phone = COALESCE($19, emergency_contact_phone)
       WHERE id = $20
       RETURNING *`,
      [
        parsed.name ?? null,
        parsed.email ? parsed.email.toLowerCase() : null,
        parsed.phone ?? null,
        parsed.address ?? null,
        parsed.courseName ?? null,
        parsed.paymentStatus ?? null,
        parsed.licenceStatus ?? null,
        parsed.accountStatus ?? null,
        parsed.primaryInstructorId ?? null,
        parsed.trainingPreferences ? JSON.stringify(parsed.trainingPreferences) : null,
        parsed.lessonsCompleted ?? null,
        parsed.totalLessons ?? null,
        parsed.totalFee ?? null,
        parsed.amountPaid ?? null,
        parsed.licenceNumber ?? null,
        parsed.testDate || null,
        parsed.emergencyContactName ?? null,
        parsed.emergencyContactRelation ?? null,
        parsed.emergencyContactPhone ?? null,
        req.params.id,
      ]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, 'Learner not found.');
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/training-access',
  requireRoles('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { trainingAccess, reason } = req.body as {
        trainingAccess?: 'Allowed' | 'On Hold';
        reason?: string;
      };
      if (trainingAccess !== 'Allowed' && trainingAccess !== 'On Hold') {
        throw new HttpError(400, 'trainingAccess must be Allowed or On Hold.');
      }
      const approvalMeta = {
        status: trainingAccess,
        reason: reason || 'Admin manual update',
        approvedBy: req.user!.name,
        approvedAt: new Date().toISOString().slice(0, 10),
        isException: true,
      };
      const result = await query(
        `UPDATE learners
         SET training_access = $1,
             training_permission_manual_override = TRUE,
             training_approval = $2
         WHERE id = $3
         RETURNING *`,
        [trainingAccess, JSON.stringify(approvalMeta), req.params.id]
      );
      if (!result.rows[0]) {
        throw new HttpError(404, 'Learner not found.');
      }
      res.json({ success: true, data: result.rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
