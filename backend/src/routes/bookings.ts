import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/database';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import type { AuthenticatedRequest } from '../types';
import { bookingSchema, updateBookingSchema } from '../validators/schemas';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const role = req.user!.role;
    const baseQuery = `
      SELECT b.*,
             l.name AS learner_name,
             i.name AS instructor_name,
             v.registration_number AS vehicle_registration,
             v.model AS vehicle_model
      FROM bookings b
      JOIN learners l ON l.id = b.learner_id
      JOIN instructors i ON i.id = b.instructor_id
      LEFT JOIN vehicles v ON v.id = b.vehicle_id
    `;

    if (role === 'learner') {
      const result = await query(
        `${baseQuery} WHERE l.user_id = $1 OR LOWER(l.email) = LOWER($2) ORDER BY b.booking_date DESC, b.start_time ASC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    if (role === 'instructor') {
      const result = await query(
        `${baseQuery} WHERE i.user_id = $1 OR LOWER(i.email) = LOWER($2) ORDER BY b.booking_date DESC, b.start_time ASC`,
        [req.user!.userId, req.user!.email]
      );
      res.json({ success: true, data: result.rows });
      return;
    }

    const result = await query(
      `${baseQuery} ORDER BY b.booking_date DESC, b.start_time ASC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

const STANDARD_SLOTS = [
  { startTime: '07:00', endTime: '08:00', label: '07:00 – 08:00' },
  { startTime: '08:00', endTime: '09:00', label: '08:00 – 09:00' },
  { startTime: '09:00', endTime: '10:00', label: '09:00 – 10:00' },
  { startTime: '10:00', endTime: '11:00', label: '10:00 – 11:00' },
  { startTime: '14:00', endTime: '15:00', label: '14:00 – 15:00' },
  { startTime: '15:00', endTime: '16:00', label: '15:00 – 16:00' },
  { startTime: '16:00', endTime: '17:00', label: '16:00 – 17:00' },
  { startTime: '17:00', endTime: '18:00', label: '17:00 – 18:00' },
];

router.get('/available-slots', requireRoles('learner', 'admin', 'staff'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const date = String(req.query.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new HttpError(400, 'Valid date (YYYY-MM-DD) is required.');
    }

    const learnerRes = await query<{
      id: string;
      primary_instructor_id: string | null;
      course_id: string | null;
      course_name: string;
    }>(
      `SELECT id, primary_instructor_id, course_id, course_name
       FROM learners WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1`,
      [req.user!.userId, req.user!.email]
    );
    const learner = learnerRes.rows[0];
    if (!learner && req.user!.role === 'learner') {
      res.json({ success: true, data: [] });
      return;
    }

    const [bookingsRes, leaveRes, instructorsRes, vehiclesRes, maintRes, expiredDocRes] =
      await Promise.all([
        query<{
          learner_id: string;
          instructor_id: string;
          vehicle_id: string | null;
          start_time: string;
          end_time: string;
        }>(
          `SELECT learner_id, instructor_id, vehicle_id, start_time::text, end_time::text
           FROM bookings
           WHERE booking_date = $1::date AND status IN ('Scheduled', 'Rescheduled')`,
          [date]
        ),
        query<{ user_id: string }>(
          `SELECT requester_id AS user_id FROM leave_requests
           WHERE requester_role = 'instructor' AND status = 'Approved'
             AND $1::date BETWEEN from_date AND to_date`,
          [date]
        ),
        query<{ id: string; user_id: string | null; status: string }>(
          `SELECT id, user_id, status FROM instructors WHERE status = 'Active'`
        ),
        query<{ id: string; status: string }>(
          `SELECT id, status FROM vehicles WHERE status = 'Available'`
        ),
        query<{ vehicle_id: string }>(
          `SELECT vehicle_id FROM maintenance_records
           WHERE status IN ('Scheduled', 'In Progress') AND service_date = $1::date`,
          [date]
        ),
        query<{ vehicle_id: string }>(
          `SELECT vehicle_id FROM vehicle_documents
           WHERE is_mandatory = TRUE AND expiry_date < $1::date`,
          [date]
        ),
      ]);

    const leaveUserIds = new Set(leaveRes.rows.map((r) => r.user_id));
    const blockedVehicles = new Set([
      ...maintRes.rows.map((r) => r.vehicle_id),
      ...expiredDocRes.rows.map((r) => r.vehicle_id),
    ]);
    const eligibleInstructors = instructorsRes.rows.filter(
      (i) => !i.user_id || !leaveUserIds.has(i.user_id)
    );
    const eligibleVehicles = vehiclesRes.rows.filter((v) => !blockedVehicles.has(v.id));

    const available = STANDARD_SLOTS.filter((slot) => {
      const overlaps = bookingsRes.rows.filter(
        (b) => b.start_time.slice(0, 5) < slot.endTime && b.end_time.slice(0, 5) > slot.startTime
      );
      if (learner && overlaps.some((b) => b.learner_id === learner.id)) {
        return false;
      }
      const busyInstructors = new Set(overlaps.map((b) => b.instructor_id));
      const freeInstructor = eligibleInstructors.some((i) => !busyInstructors.has(i.id));
      if (!freeInstructor) return false;

      if (eligibleVehicles.length > 0) {
        const busyVehicles = new Set(overlaps.map((b) => b.vehicle_id).filter(Boolean));
        const freeVehicle = eligibleVehicles.some((v) => !busyVehicles.has(v.id));
        if (!freeVehicle) return false;
      }
      return true;
    });

    res.json({ success: true, data: available });
  } catch (err) {
    next(err);
  }
});

const learnerBookingRequestSchema = z.object({
  courseId: z.string().uuid().optional(),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  lessonType: z.string().trim().min(2).max(120),
  notes: z.string().trim().max(500).optional().default(''),
});

router.post('/request', requireRoles('learner'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = learnerBookingRequestSchema.parse(req.body);
    if (parsed.endTime <= parsed.startTime) {
      throw new HttpError(400, 'End time must be after start time.');
    }

    const created = await withTransaction(async (client) => {
      const learnerRes = await client.query<{
        id: string;
        name: string;
        course_id: string | null;
        course_name: string;
        primary_instructor_id: string | null;
        training_access: string;
        account_status: string;
      }>(
        `SELECT id, name, course_id, course_name, primary_instructor_id, training_access, account_status
         FROM learners WHERE user_id = $1 OR LOWER(email) = LOWER($2) LIMIT 1 FOR UPDATE`,
        [req.user!.userId, req.user!.email]
      );
      const learner = learnerRes.rows[0];
      if (!learner) {
        throw new HttpError(404, 'Learner profile not found.');
      }
      if (learner.account_status !== 'Active') {
        throw new HttpError(403, `Your account is ${learner.account_status}. Booking requests are disabled.`);
      }
      if (learner.training_access !== 'Allowed') {
        throw new HttpError(403, 'Training access is currently restricted for your account.');
      }

      const courseId = parsed.courseId || learner.course_id;
      if (parsed.courseId && learner.course_id && parsed.courseId !== learner.course_id) {
        throw new HttpError(403, 'You can only request bookings for your enrolled course.');
      }

      const learnerOverlap = await client.query(
        `SELECT id FROM bookings
         WHERE learner_id = $1
           AND booking_date = $2::date
           AND status IN ('Scheduled', 'Rescheduled')
           AND start_time < $4::time
           AND end_time > $3::time
         LIMIT 1`,
        [learner.id, parsed.bookingDate, parsed.startTime, parsed.endTime]
      );
      if (learnerOverlap.rows[0]) {
        throw new HttpError(409, 'You already have an overlapping booking at that date and time.');
      }

      // Find an available active instructor (prefer primary_instructor_id)
      const insRes = await client.query<{ id: string; user_id: string | null; name: string }>(
        `SELECT i.id, i.user_id, i.name
         FROM instructors i
         WHERE i.status = 'Active'
           AND NOT EXISTS (
             SELECT 1 FROM leave_requests lr
             WHERE lr.requester_id = i.user_id
               AND lr.requester_role = 'instructor'
               AND lr.status = 'Approved'
               AND $1::date BETWEEN lr.from_date AND lr.to_date
           )
           AND NOT EXISTS (
             SELECT 1 FROM bookings b
             WHERE b.instructor_id = i.id
               AND b.booking_date = $1::date
               AND b.status IN ('Scheduled', 'Rescheduled')
               AND b.start_time < $3::time
               AND b.end_time > $2::time
           )
         ORDER BY (CASE WHEN i.id = $4 THEN 0 ELSE 1 END), i.created_at ASC
         LIMIT 1`,
        [parsed.bookingDate, parsed.startTime, parsed.endTime, learner.primary_instructor_id]
      );
      const instructor = insRes.rows[0];
      if (!instructor) {
        throw new HttpError(409, 'No instructors are available for the selected date and time slot.');
      }

      // Find an available vehicle
      const vehRes = await client.query<{ id: string }>(
        `SELECT v.id
         FROM vehicles v
         WHERE v.status = 'Available'
           AND NOT EXISTS (
             SELECT 1 FROM maintenance_records m
             WHERE m.vehicle_id = v.id
               AND m.status IN ('Scheduled', 'In Progress')
               AND m.service_date = $1::date
           )
           AND NOT EXISTS (
             SELECT 1 FROM vehicle_documents vd
             WHERE vd.vehicle_id = v.id
               AND vd.is_mandatory = TRUE
               AND vd.expiry_date < $1::date
           )
           AND NOT EXISTS (
             SELECT 1 FROM bookings b
             WHERE b.vehicle_id = v.id
               AND b.booking_date = $1::date
               AND b.status IN ('Scheduled', 'Rescheduled')
               AND b.start_time < $3::time
               AND b.end_time > $2::time
           )
         ORDER BY v.created_at ASC
         LIMIT 1`,
        [parsed.bookingDate, parsed.startTime, parsed.endTime]
      );
      const vehicleId = vehRes.rows[0]?.id ?? null;

      const insertRes = await client.query(
        `INSERT INTO bookings (
           learner_id, instructor_id, vehicle_id, course_id, lesson_type,
           booking_date, start_time, end_time, status, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Scheduled', $9)
         RETURNING *`,
        [
          learner.id,
          instructor.id,
          vehicleId,
          courseId,
          parsed.lessonType,
          parsed.bookingDate,
          parsed.startTime,
          parsed.endTime,
          parsed.notes ? `[Learner Request] ${parsed.notes}` : '[Learner Request]',
        ]
      );
      return insertRes.rows[0];
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

const learnerBookingActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('cancel'),
    notes: z.string().trim().max(500).optional().default(''),
  }),
  z.object({
    action: z.literal('reschedule'),
    bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    notes: z.string().trim().max(500).optional().default(''),
  }),
]);

router.patch('/:id/learner-action', requireRoles('learner'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = learnerBookingActionSchema.parse(req.body);
    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        learner_id: string;
        instructor_id: string;
        vehicle_id: string | null;
        status: string;
        notes: string;
      }>(
        `SELECT b.id, b.learner_id, b.instructor_id, b.vehicle_id, b.status, b.notes
         FROM bookings b
         JOIN learners l ON l.id = b.learner_id
         WHERE b.id = $1 AND (l.user_id = $2 OR LOWER(l.email) = LOWER($3))
         LIMIT 1 FOR UPDATE`,
        [req.params.id, req.user!.userId, req.user!.email]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new HttpError(404, 'Booking not found for your account.');
      }
      if (!['Scheduled', 'Rescheduled'].includes(existing.status)) {
        throw new HttpError(400, `Cannot modify a booking with status ${existing.status}.`);
      }

      if (parsed.action === 'cancel') {
        const nextNotes = parsed.notes
          ? `${existing.notes ? `${existing.notes} | ` : ''}[Learner Cancelled] ${parsed.notes}`
          : existing.notes;
        const upd = await client.query(
          `UPDATE bookings SET status = 'Cancelled', notes = $1 WHERE id = $2 RETURNING *`,
          [nextNotes, existing.id]
        );
        return upd.rows[0];
      }

      if (parsed.endTime <= parsed.startTime) {
        throw new HttpError(400, 'End time must be after start time.');
      }

      // Check learner & instructor & vehicle overlaps for the new slot
      const overlapRes = await client.query(
        `SELECT id FROM bookings
         WHERE id <> $1
           AND booking_date = $2::date
           AND status IN ('Scheduled', 'Rescheduled')
           AND start_time < $4::time
           AND end_time > $3::time
           AND (learner_id = $5 OR instructor_id = $6 OR ($7::uuid IS NOT NULL AND vehicle_id = $7::uuid))
         LIMIT 1`,
        [
          existing.id,
          parsed.bookingDate,
          parsed.startTime,
          parsed.endTime,
          existing.learner_id,
          existing.instructor_id,
          existing.vehicle_id,
        ]
      );
      if (overlapRes.rows[0]) {
        throw new HttpError(409, 'Selected time slot is unavailable due to an existing booking.');
      }

      const nextNotes = parsed.notes
        ? `${existing.notes ? `${existing.notes} | ` : ''}[Learner Rescheduled] ${parsed.notes}`
        : existing.notes;

      const upd = await client.query(
        `UPDATE bookings
         SET booking_date = $1::date,
             start_time = $2::time,
             end_time = $3::time,
             status = 'Rescheduled',
             notes = $4
         WHERE id = $5
         RETURNING *`,
        [parsed.bookingDate, parsed.startTime, parsed.endTime, nextNotes, existing.id]
      );
      return upd.rows[0];
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'staff'), async (req, res, next) => {
  try {
    const parsed = bookingSchema.parse(req.body);
    if (parsed.endTime <= parsed.startTime) {
      throw new HttpError(400, 'End time must be after start time.');
    }

    const created = await withTransaction(async (client) => {
      // Lock instructor row to serialize concurrent booking checks
      const insRes = await client.query<{ id: string; user_id: string | null; status: string; name: string }>(
        `SELECT id, user_id, status, name FROM instructors WHERE id = $1 FOR UPDATE`,
        [parsed.instructorId]
      );
      const instructor = insRes.rows[0];
      if (!instructor) {
        throw new HttpError(404, 'Instructor not found.');
      }
      if (instructor.status !== 'Active') {
        throw new HttpError(400, `Instructor ${instructor.name} is currently ${instructor.status}.`);
      }

      // Check approved instructor leave
      if (instructor.user_id) {
        const leaveRes = await client.query(
          `SELECT id FROM leave_requests
           WHERE requester_id = $1
             AND requester_role = 'instructor'
             AND status = 'Approved'
             AND $2::date BETWEEN from_date AND to_date
           LIMIT 1`,
          [instructor.user_id, parsed.bookingDate]
        );
        if (leaveRes.rows[0]) {
          throw new HttpError(409, `${instructor.name} is on approved leave on ${parsed.bookingDate}.`);
        }
      }

      // Check instructor schedule overlap
      const insOverlap = await client.query(
        `SELECT id FROM bookings
         WHERE instructor_id = $1
           AND booking_date = $2::date
           AND status IN ('Scheduled', 'Rescheduled')
           AND start_time < $4::time
           AND end_time > $3::time
         LIMIT 1`,
        [parsed.instructorId, parsed.bookingDate, parsed.startTime, parsed.endTime]
      );
      if (insOverlap.rows[0]) {
        throw new HttpError(409, `Instructor ${instructor.name} already has an overlapping lesson.`);
      }

      // Check learner schedule overlap
      const learnerOverlap = await client.query(
        `SELECT id FROM bookings
         WHERE learner_id = $1
           AND booking_date = $2::date
           AND status IN ('Scheduled', 'Rescheduled')
           AND start_time < $4::time
           AND end_time > $3::time
         LIMIT 1`,
        [parsed.learnerId, parsed.bookingDate, parsed.startTime, parsed.endTime]
      );
      if (learnerOverlap.rows[0]) {
        throw new HttpError(409, 'Learner already has an overlapping booking at that time.');
      }

      // Check vehicle eligibility, maintenance, expired mandatory documents, and overlap
      if (parsed.vehicleId) {
        const vehRes = await client.query<{ id: string; status: string; registration_number: string }>(
          `SELECT id, status, registration_number FROM vehicles WHERE id = $1 FOR UPDATE`,
          [parsed.vehicleId]
        );
        const vehicle = vehRes.rows[0];
        if (!vehicle) {
          throw new HttpError(404, 'Vehicle not found.');
        }
        if (vehicle.status !== 'Available') {
          throw new HttpError(
            400,
            `Vehicle ${vehicle.registration_number} is currently ${vehicle.status} and cannot be booked.`
          );
        }

        const maintRes = await client.query(
          `SELECT id FROM maintenance_records
           WHERE vehicle_id = $1
             AND status IN ('Scheduled', 'In Progress')
             AND service_date = $2::date
           LIMIT 1`,
          [parsed.vehicleId, parsed.bookingDate]
        );
        if (maintRes.rows[0]) {
          throw new HttpError(
            409,
            `Vehicle ${vehicle.registration_number} has scheduled or active maintenance on ${parsed.bookingDate}.`
          );
        }

        const expiredDocRes = await client.query(
          `SELECT document_type FROM vehicle_documents
           WHERE vehicle_id = $1
             AND is_mandatory = TRUE
             AND expiry_date < $2::date
           LIMIT 1`,
          [parsed.vehicleId, parsed.bookingDate]
        );
        if (expiredDocRes.rows[0]) {
          throw new HttpError(
            409,
            `Vehicle ${vehicle.registration_number} has an expired mandatory document (${expiredDocRes.rows[0].document_type}).`
          );
        }

        const vehOverlap = await client.query(
          `SELECT id FROM bookings
           WHERE vehicle_id = $1
             AND booking_date = $2::date
             AND status IN ('Scheduled', 'Rescheduled')
             AND start_time < $4::time
             AND end_time > $3::time
           LIMIT 1`,
          [parsed.vehicleId, parsed.bookingDate, parsed.startTime, parsed.endTime]
        );
        if (vehOverlap.rows[0]) {
          throw new HttpError(
            409,
            `Vehicle ${vehicle.registration_number} is already booked for that time slot.`
          );
        }
      }

      const insertRes = await client.query(
        `INSERT INTO bookings (
           learner_id, instructor_id, vehicle_id, course_id, lesson_type,
           booking_date, start_time, end_time, status, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Scheduled', $9)
         RETURNING *`,
        [
          parsed.learnerId,
          parsed.instructorId,
          parsed.vehicleId ?? null,
          parsed.courseId ?? null,
          parsed.lessonType,
          parsed.bookingDate,
          parsed.startTime,
          parsed.endTime,
          parsed.notes,
        ]
      );

      return insertRes.rows[0];
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireRoles('admin', 'staff', 'instructor'), async (req, res, next) => {
  try {
    const parsed = updateBookingSchema.parse(req.body);
    const result = await query(
      `UPDATE bookings
       SET booking_date = COALESCE($1, booking_date),
           start_time = COALESCE($2, start_time),
           end_time = COALESCE($3, end_time),
           status = COALESCE($4, status),
           notes = COALESCE($5, notes)
       WHERE id = $6
       RETURNING *`,
      [
        parsed.bookingDate ?? null,
        parsed.startTime ?? null,
        parsed.endTime ?? null,
        parsed.status ?? null,
        parsed.notes ?? null,
        req.params.id,
      ]
    );
    if (!result.rows[0]) {
      throw new HttpError(404, 'Booking not found.');
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
