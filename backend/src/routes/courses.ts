import { Router } from 'express';
import { query } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { courseSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

router.get('/', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT c.id, c.title, c.description, c.duration_weeks, c.lesson_package_count,
              c.vehicle_category, c.fee, c.status, c.created_at,
              COUNT(l.id)::int AS enrolled_count
       FROM courses c
       LEFT JOIN learners l
         ON l.course_id = c.id
         OR (l.course_id IS NULL AND LOWER(l.course_name) = LOWER(c.title))
       GROUP BY c.id
       ORDER BY c.fee ASC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = courseSchema.parse(req.body);
    const result = await query(
      `INSERT INTO courses (title, description, duration_weeks, lesson_package_count, vehicle_category, fee, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        parsed.title,
        parsed.description,
        parsed.durationWeeks,
        parsed.lessonPackageCount,
        parsed.vehicleCategory,
        parsed.fee,
        parsed.status,
      ]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const parsed = courseSchema.partial().parse(req.body);
    const result = await query(
      `UPDATE courses
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           duration_weeks = COALESCE($3, duration_weeks),
           lesson_package_count = COALESCE($4, lesson_package_count),
           vehicle_category = COALESCE($5, vehicle_category),
           fee = COALESCE($6, fee),
           status = COALESCE($7, status)
       WHERE id = $8
       RETURNING *`,
      [
        parsed.title ?? null,
        parsed.description ?? null,
        parsed.durationWeeks ?? null,
        parsed.lessonPackageCount ?? null,
        parsed.vehicleCategory ?? null,
        parsed.fee ?? null,
        parsed.status ?? null,
        req.params.id,
      ]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, 'Course not found.');
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
