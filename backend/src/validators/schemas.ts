import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const registerAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(7).max(30),
  password: z.string().min(8).max(100),
  inviteCode: z.string().trim().optional(),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(7).max(30),
  password: z.string().min(8).max(100).optional(),
  role: z.enum(['admin', 'staff', 'instructor', 'learner']),
  status: z.enum(['Active', 'Inactive']).optional(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(180).optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  role: z.enum(['admin', 'staff', 'instructor', 'learner']).optional(),
  status: z.enum(['Active', 'Inactive']).optional(),
});

export const learnerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(7).max(30),
  address: z.string().trim().max(500).optional().default(''),
  emergencyContactName: z.string().trim().max(120).optional().default(''),
  emergencyContactRelation: z.string().trim().max(60).optional().default(''),
  emergencyContactPhone: z.string().trim().max(30).optional().default(''),
  courseId: z.string().uuid().optional().nullable(),
  courseName: z.string().trim().min(1).max(120),
  totalLessons: z.number().int().positive().optional(),
  lessonsCompleted: z.number().int().min(0).optional(),
  totalFee: z.number().nonnegative().optional(),
  amountPaid: z.number().nonnegative().optional(),
  paymentStatus: z.enum(['Paid', 'Partial', 'Pending', 'Overdue']).optional(),
  licenceStatus: z
    .enum(['Not Applied', 'Applied', 'Test Scheduled', 'Passed', 'Failed', 'Issued'])
    .optional(),
  trainingAccess: z.enum(['Allowed', 'On Hold']).optional(),
  trainingPermissionManualOverride: z.boolean().optional(),
  accountStatus: z.enum(['Active', 'Inactive']).optional(),
  licenceNumber: z.string().trim().max(60).optional().default(''),
  testDate: z.string().optional().nullable(),
  trainingPreferences: z.record(z.string(), z.unknown()).optional().nullable(),
  primaryInstructorId: z.string().uuid().optional().nullable(),
});

export const instructorSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Phone number must be exactly 10 digits with no symbols.'),
  gender: z.string().trim().max(30).optional().default('Prefer not to say'),
  licenceNumber: z.string().trim().max(60).optional().default(''),
  courses: z.array(z.string().trim()).optional().default([]),
  availabilityDays: z.array(z.string().trim()).optional().default(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']),
  status: z.enum(['Active', 'On Leave', 'Inactive']).optional().default('Active'),
});

export const courseSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().default(''),
  durationWeeks: z.number().int().positive(),
  lessonPackageCount: z.number().int().positive(),
  vehicleCategory: z.enum(['Manual', 'Automatic']),
  fee: z.number().nonnegative(),
  status: z.enum(['Active', 'Inactive']).optional().default('Active'),
});

export const bookingSchema = z.object({
  learnerId: z.string().uuid(),
  instructorId: z.string().uuid(),
  vehicleId: z.string().uuid().optional().nullable(),
  courseId: z.string().uuid().optional().nullable(),
  lessonType: z.string().trim().min(2).max(120),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  notes: z.string().trim().max(500).optional().default(''),
});

export const updateBookingSchema = z.object({
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  status: z.enum(['Scheduled', 'Completed', 'Rescheduled', 'Cancelled']).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const vehicleSchema = z.object({
  registrationNumber: z.string().trim().min(3).max(40),
  name: z.string().trim().min(2).max(120),
  model: z.string().trim().min(1).max(120),
  vehicleType: z.enum(['Car', 'Two-Wheeler']),
  manufacturer: z.string().trim().max(80).optional().default(''),
  manufacturingYear: z.number().int().min(1990).max(2100).optional().default(2024),
  fuelType: z.string().trim().max(30).optional().default('Petrol'),
  transmission: z.string().trim().max(30).optional().default('Manual'),
  odometerReading: z.number().int().min(0).optional().default(0),
  purchaseDate: z.string().optional().nullable(),
  status: z
    .enum(['Available', 'In Use', 'Under Maintenance', 'Out of Service', 'Retired'])
    .optional()
    .default('Available'),
  insuranceProvider: z.string().trim().max(120).optional().default(''),
  insuranceExpiry: z.string().optional().nullable(),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const maintenanceSchema = z.object({
  vehicleId: z.string().uuid(),
  maintenanceType: z.string().trim().min(2).max(60),
  description: z.string().trim().min(2).max(1000),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nextServiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  cost: z.number().nonnegative(),
  serviceProvider: z.string().trim().max(120).optional().default(''),
  odometerAtService: z.number().int().min(0).optional().default(0),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']).optional().default('Scheduled'),
});

export const vehicleDocumentSchema = z.object({
  vehicleId: z.string().uuid(),
  documentType: z.string().trim().min(2).max(60),
  documentNumber: z.string().trim().max(80).optional().default(''),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isMandatory: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional().default(''),
});

export const attendanceSchema = z.object({
  bookingId: z.string().uuid().optional().nullable(),
  learnerId: z.string().uuid().optional().nullable(),
  instructorId: z.string().uuid().optional().nullable(),
  userId: z.string().uuid().optional().nullable(),
  attendanceScope: z.enum(['LEARNER', 'EMPLOYEE']),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'ON_LEAVE']),
  remarks: z.string().trim().max(500).optional().default(''),
});

export const paymentSchema = z.object({
  learnerId: z.string().uuid(),
  courseId: z.string().uuid().optional().nullable(),
  courseName: z.string().trim().min(1).max(120),
  totalFee: z.number().nonnegative(),
  amountPaid: z.number().positive(),
  method: z.enum(['Card', 'Bank Transfer', 'Cash', 'UPI']),
  notes: z.string().trim().max(500).optional().default(''),
});

export const leaveRequestSchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3).max(1000),
});

export const leaveReviewSchema = z.object({
  status: z.enum(['Approved', 'Rejected', 'Cancelled']),
  reviewReason: z.string().trim().max(500).optional().default(''),
});

export const licenceRecordSchema = z.object({
  learnerId: z.string().uuid(),
  licenceType: z.string().trim().min(2).max(60),
  applicationStatus: z
    .enum([
      'Not Applied',
      'Applied',
      'Submitted',
      'Verified',
      'Test Scheduled',
      'Passed',
      'Failed',
      'Approved',
      'Issued',
    ])
    .optional()
    .default('Not Applied'),
  applicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  testResult: z.enum(['Pending', 'Passed', 'Failed']).optional().default('Pending'),
  retestStatus: z.enum(['Not Required', 'Eligible', 'Scheduled']).optional().default('Not Required'),
  licenceNumber: z.string().trim().max(60).optional().default(''),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(500).optional().default(''),
});
