import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRoles } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import {
  formatAnalyticsCsv,
  getEmployeePerformanceAnalytics,
  resolveInstructorIdForUser,
} from '../services/analyticsService';
import {
  getFleetAnalytics,
  getFleetVehicleDetails,
} from '../services/fleetAnalyticsService';
import type { AuthenticatedRequest } from '../types';

const router = Router();
router.use(requireAuth);

const analyticsQuerySchema = z.object({
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  instructorId: z.string().uuid().optional(),
  category: z.string().optional(),
  search: z.string().max(100).optional(),
  sortBy: z
    .enum(['rank', 'score', 'completion', 'feedback', 'lessons', 'name'])
    .optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  wFeedback: z.coerce.number().min(0).max(1).optional(),
  wCompletion: z.coerce.number().min(0).max(1).optional(),
  wLicence: z.coerce.number().min(0).max(1).optional(),
  wSkill: z.coerce.number().min(0).max(1).optional(),
  wEngagement: z.coerce.number().min(0).max(1).optional(),
  wReliability: z.coerce.number().min(0).max(1).optional(),
});

router.get(
  '/modules',
  requireRoles('admin', 'instructor'),
  (_req, res) => {
    res.json({
      success: true,
      data: [
        { key: 'employee-performance', label: 'Employee Performance Analytics', status: 'active' },
        { key: 'fleet-analytics', label: 'Fleet Analytics', status: 'active' },
      ],
    });
  }
);

router.get(
  '/employee-performance',
  requireRoles('admin', 'instructor'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = analyticsQuerySchema.parse(req.query);

      let scopeInstructorId: string | undefined;
      if (req.user!.role === 'instructor') {
        const ownId = await resolveInstructorIdForUser(
          req.user!.userId,
          req.user!.email
        );
        if (!ownId) {
          throw new HttpError(404, 'Instructor profile not found for this account.');
        }
        if (parsed.instructorId && parsed.instructorId !== ownId) {
          throw new HttpError(
            403,
            'Instructors can only access their own performance analytics.'
          );
        }
        scopeInstructorId = ownId;
      }

      const weights =
        parsed.wFeedback !== undefined ||
        parsed.wCompletion !== undefined ||
        parsed.wLicence !== undefined ||
        parsed.wSkill !== undefined ||
        parsed.wEngagement !== undefined ||
        parsed.wReliability !== undefined
          ? {
              feedbackRating: parsed.wFeedback,
              lessonCompletionRate: parsed.wCompletion,
              licenceSuccessRate: parsed.wLicence,
              skillImprovement: parsed.wSkill,
              learnerEngagement: parsed.wEngagement,
              instructorReliability: parsed.wReliability,
            }
          : undefined;

      const data = await getEmployeePerformanceAnalytics(
        {
          fromDate: parsed.fromDate,
          toDate: parsed.toDate,
          instructorId: parsed.instructorId,
          category: parsed.category,
          search: parsed.search,
          sortBy: parsed.sortBy,
          sortDir: parsed.sortDir,
          page: parsed.page,
          limit: parsed.limit,
          weights,
        },
        scopeInstructorId
      );

      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/employee-performance/export',
  requireRoles('admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = analyticsQuerySchema.parse(req.query);
      const data = await getEmployeePerformanceAnalytics({
        fromDate: parsed.fromDate,
        toDate: parsed.toDate,
        instructorId: parsed.instructorId,
        category: parsed.category,
        search: parsed.search,
        sortBy: parsed.sortBy,
        sortDir: parsed.sortDir,
        page: 1,
        limit: 50,
      });

      const csv = formatAnalyticsCsv(data);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="firstgear-intelligence-report.csv"'
      );
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  }
);

const fleetQuerySchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  vehicleType: z.string().optional(),
  status: z.string().optional(),
  search: z.string().max(100).optional(),
  sortBy: z.enum(['revenue', 'maintenance', 'netContribution', 'utilisation', 'bookings', 'reg']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

router.get(
  '/fleet',
  requireRoles('admin', 'staff'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = fleetQuerySchema.parse(req.query);
      const data = await getFleetAnalytics(parsed);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/fleet/vehicles/:vehicleId',
  requireRoles('admin', 'staff'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const vehicleId = z.string().uuid().parse(req.params.vehicleId);
      const data = await getFleetVehicleDetails(vehicleId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
