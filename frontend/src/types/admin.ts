export type PaymentStatus = 'Paid' | 'Partial' | 'Pending' | 'Refunded';
export type LearnerPaymentStatus = 'Paid' | 'Partial' | 'Pending' | 'Overdue';
export type LearnerLicenceStatus =
  | 'Not Applied'
  | 'Applied'
  | 'Test Scheduled'
  | 'Passed'
  | 'Failed'
  | 'Issued';
export type TrainingAccess = 'Allowed' | 'On Hold';
export type LearnerAccountStatus = 'Active' | 'Inactive';
export type VehicleCategory = 'Manual' | 'Automatic';

export interface LearnerDocument {
  name: string;
  verified: boolean;
  fileName?: string;
}

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface TrainingApprovalMeta {
  status: TrainingAccess;
  reason: string;
  approvedBy: string;
  approvedAt: string;
  isException: boolean;
}

export interface LearnerActivityItem {
  id: string;
  date: string;
  action: string;
  actor: string;
}

export type TrainingDay =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export type TrainingTimePeriod = 'Morning' | 'Afternoon' | 'Evening';

export interface LearnerTrainingPreferences {
  preferredDays: TrainingDay[];
  preferredTimePeriods: TrainingTimePeriod[];
  lessonsPerWeek: number;
}

export interface LearnerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  emergencyContact: EmergencyContact;
  enrolledDate: string;
  courseName: string;
  lessonsCompleted: number;
  totalLessons: number;
  totalFee: number;
  amountPaid: number;
  paymentStatus: LearnerPaymentStatus;
  licenceStatus: LearnerLicenceStatus;
  trainingAccess: TrainingAccess;
  trainingPermissionManualOverride: boolean;
  trainingApproval?: TrainingApprovalMeta;
  accountStatus: LearnerAccountStatus;
  licenceNumber: string;
  testDate: string;
  documents: LearnerDocument[];
  activityHistory: LearnerActivityItem[];
  trainingPreferences?: LearnerTrainingPreferences;
  primaryInstructorId?: string;
  primaryInstructorName?: string;
}

export type InstructorStatus = 'Active' | 'On Leave' | 'Inactive';

export interface InstructorLessonHistoryItem {
  id: string;
  date: string;
  learnerName: string;
  topic: string;
  status: 'Completed' | 'Cancelled';
}

export interface InstructorRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  gender?: 'Male' | 'Female' | 'Other';
  courses?: string[];
  transmission: 'Manual' | 'Automatic' | 'Both';
  status: InstructorStatus;
  availabilityDays: string[];
  workingHours: string;
  assignedLearners: string[];
  attendanceRate: string;
  lessonsThisMonth: number;
  lessonHistory: InstructorLessonHistoryItem[];
}

export interface CourseRecord {
  id: string;
  title: string;
  description: string;
  durationWeeks: number;
  lessonPackageCount: number;
  vehicleCategory: VehicleCategory;
  fee: number;
  enrolledCount: number;
  status: 'Active' | 'Inactive';
}

export type BookingStatus =
  | 'Scheduled'
  | 'Completed'
  | 'Rescheduled'
  | 'Cancelled';

export interface BookingRecord {
  id: string;
  date: string;
  time: string;
  learnerName: string;
  instructorName: string;
  vehicleLabel: string;
  lessonType: string;
  status: BookingStatus;
}

export type VehicleStatus = 'Available' | 'In Lesson' | 'Maintenance';

export interface MaintenanceRecord {
  id: string;
  date: string;
  summary: string;
  cost: string;
}

export interface VehicleRecord {
  id: string;
  model: string;
  registrationNumber: string;
  category: VehicleCategory;
  status: VehicleStatus;
  insuranceProvider: string;
  insuranceExpiry: string;
  lastServiceDate: string;
  maintenanceRecords: MaintenanceRecord[];
}

export type PaymentMethod = 'Card' | 'Bank Transfer' | 'Cash' | 'UPI';
export type RefundStatus = 'None' | 'Requested' | 'Processed';

export interface PaymentRecord {
  id: string;
  learnerName: string;
  courseName: string;
  totalFee: number;
  amountPaid: number;
  method: PaymentMethod;
  status: PaymentStatus;
  refundStatus: RefundStatus;
  date: string;
  notes?: string;
}

export type LicenceApplicationStatus =
  | 'Submitted'
  | 'Verified'
  | 'Test Scheduled'
  | 'Approved';

export type TestResult = 'Pending' | 'Passed' | 'Failed';
export type RetestStatus = 'Not Required' | 'Scheduled' | 'Eligible';

export interface LicenceDocumentCheck {
  label: string;
  submitted: boolean;
}

export interface LicenceRecord {
  id: string;
  learnerName: string;
  licenceType: 'Learner Permit' | 'Provisional' | 'Full Licence';
  applicationStatus: LicenceApplicationStatus;
  applicationDate: string;
  testDate: string;
  testResult: TestResult;
  retestStatus: RetestStatus;
  licenceExpiry: string;
  documents: LicenceDocumentCheck[];
}
