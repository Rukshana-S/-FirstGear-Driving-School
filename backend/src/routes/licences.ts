import { Router } from 'express';
import { query, withTransaction } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import type { AuthenticatedRequest } from '../types';
import { licenceRecordSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

router.get('/', requireRoles('admin', 'staff', 'learner'), async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.user!.role === 'learner') {
      const result = await query(
        `SELECT lr.*, l.name AS learner_name
         FROM licence_records lr
         JOIN learners l ON l.id = lr.learner_id
         WHERE l.user_id = $1 OR LOWER(l.email) = LOWER($2)
         ORDER BY lr.created_at DESC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    const result = await query(
      `SELECT lr.*, l.name AS learner_name
       FROM licence_records lr
       JOIN learners l ON l.id = lr.learner_id
       ORDER BY lr.created_at DESC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'staff'), async (req, res, next) => {
  try {
    const parsed = licenceRecordSchema.parse(req.body);
    const created = await withTransaction(async (client) => {
      const resInsert = await client.query(
        `INSERT INTO licence_records (
           learner_id, licence_type, application_status, application_date,
           test_date, test_result, retest_status, licence_number, expiry_date, notes
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING *`,
        [
          parsed.learnerId,
          parsed.licenceType,
          parsed.applicationStatus,
          parsed.applicationDate || null,
          parsed.testDate || null,
          parsed.testResult,
          parsed.retestStatus,
          parsed.licenceNumber,
          parsed.expiryDate || null,
          parsed.notes,
        ]
      );

      await client.query(
        `UPDATE learners
         SET licence_status = $1,
             test_date = COALESCE($2, test_date),
             licence_number = COALESCE(NULLIF($3, ''), licence_number)
         WHERE id = $4`,
        [
          parsed.applicationStatus,
          parsed.testDate || null,
          parsed.licenceNumber,
          parsed.learnerId,
        ]
      );

      return resInsert.rows[0];
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin', 'staff'), async (req, res, next) => {
  try {
    const parsed = licenceRecordSchema.partial().parse(req.body);
    const updated = await withTransaction(async (client) => {
      const resUpdate = await client.query(
        `UPDATE licence_records
         SET application_status = COALESCE($1, application_status),
             test_date = COALESCE($2, test_date),
             test_result = COALESCE($3, test_result),
             retest_status = COALESCE($4, retest_status),
             licence_number = COALESCE($5, licence_number),
             expiry_date = COALESCE($6, expiry_date),
             notes = COALESCE($7, notes)
         WHERE id = $8
         RETURNING *`,
        [
          parsed.applicationStatus ?? null,
          parsed.testDate || null,
          parsed.testResult ?? null,
          parsed.retestStatus ?? null,
          parsed.licenceNumber ?? null,
          parsed.expiryDate || null,
          parsed.notes ?? null,
          req.params.id,
        ]
      );
      const record = resUpdate.rows[0];
      if (!record) {
        throw new HttpError(404, 'Licence record not found.');
      }

      await client.query(
        `UPDATE learners
         SET licence_status = $1,
             test_date = COALESCE($2, test_date),
             licence_number = COALESCE(NULLIF($3, ''), licence_number)
         WHERE id = $4`,
        [
          record.application_status,
          record.test_date,
          record.licence_number,
          record.learner_id,
        ]
      );

      return record;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
