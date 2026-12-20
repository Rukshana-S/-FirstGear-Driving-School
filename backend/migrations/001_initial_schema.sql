-- =============================================================================
-- FirstGear Backend - Initial Schema Migration (Idempotent)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(50) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Users (Auth & Role-Based Access Control)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'staff', 'instructor', 'learner')),
  phone VARCHAR(30) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Courses
CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(120) NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  duration_weeks INTEGER NOT NULL CHECK (duration_weeks > 0),
  lesson_package_count INTEGER NOT NULL CHECK (lesson_package_count > 0),
  vehicle_category VARCHAR(30) NOT NULL CHECK (vehicle_category IN ('Manual', 'Automatic')),
  fee NUMERIC(12, 2) NOT NULL CHECK (fee >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Instructors
CREATE TABLE IF NOT EXISTS instructors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  gender VARCHAR(30) NOT NULL DEFAULT 'Prefer not to say',
  licence_number VARCHAR(60) NOT NULL DEFAULT '',
  courses TEXT[] NOT NULL DEFAULT '{}',
  availability_days TEXT[] NOT NULL DEFAULT '{Mon,Tue,Wed,Thu,Fri}',
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'On Leave', 'Inactive')),
  attendance_rate INTEGER NOT NULL DEFAULT 100 CHECK (attendance_rate BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Learners
CREATE TABLE IF NOT EXISTS learners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  emergency_contact_name VARCHAR(120) NOT NULL DEFAULT '',
  emergency_contact_relation VARCHAR(60) NOT NULL DEFAULT '',
  emergency_contact_phone VARCHAR(30) NOT NULL DEFAULT '',
  enrolled_date DATE NOT NULL DEFAULT CURRENT_DATE,
  course_id UUID REFERENCES courses(id) ON UPDATE CASCADE ON DELETE SET NULL,
  course_name VARCHAR(120) NOT NULL,
  lessons_completed INTEGER NOT NULL DEFAULT 0 CHECK (lessons_completed >= 0),
  total_lessons INTEGER NOT NULL DEFAULT 10 CHECK (total_lessons > 0),
  total_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_fee >= 0),
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Paid', 'Partial', 'Pending', 'Overdue')),
  licence_status VARCHAR(30) NOT NULL DEFAULT 'Not Applied' CHECK (licence_status IN ('Not Applied', 'Applied', 'Test Scheduled', 'Passed', 'Failed', 'Issued')),
  training_access VARCHAR(20) NOT NULL DEFAULT 'On Hold' CHECK (training_access IN ('Allowed', 'On Hold')),
  training_permission_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  training_approval JSONB,
  account_status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (account_status IN ('Active', 'Inactive')),
  licence_number VARCHAR(60) NOT NULL DEFAULT '',
  test_date DATE,
  documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  activity_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  training_preferences JSONB,
  primary_instructor_id UUID REFERENCES instructors(id) ON UPDATE CASCADE ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Vehicles
CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_number VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  model VARCHAR(120) NOT NULL,
  vehicle_type VARCHAR(30) NOT NULL CHECK (vehicle_type IN ('Car', 'Two-Wheeler')),
  manufacturer VARCHAR(80) NOT NULL DEFAULT '',
  manufacturing_year INTEGER NOT NULL DEFAULT 2024,
  fuel_type VARCHAR(30) NOT NULL DEFAULT 'Petrol',
  transmission VARCHAR(30) NOT NULL DEFAULT 'Manual',
  odometer_reading INTEGER NOT NULL DEFAULT 0 CHECK (odometer_reading >= 0),
  purchase_date DATE,
  status VARCHAR(30) NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'In Use', 'Under Maintenance', 'Out of Service', 'Retired')),
  insurance_provider VARCHAR(120) NOT NULL DEFAULT '',
  insurance_expiry DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Maintenance Records
CREATE TABLE IF NOT EXISTS maintenance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  maintenance_type VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  service_date DATE NOT NULL,
  next_service_date DATE,
  cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
  service_provider VARCHAR(120) NOT NULL DEFAULT '',
  odometer_at_service INTEGER NOT NULL DEFAULT 0 CHECK (odometer_at_service >= 0),
  status VARCHAR(30) NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Vehicle Documents
CREATE TABLE IF NOT EXISTS vehicle_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  document_type VARCHAR(60) NOT NULL,
  document_number VARCHAR(80) NOT NULL DEFAULT '',
  issue_date DATE,
  expiry_date DATE NOT NULL,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(30) NOT NULL DEFAULT 'Valid' CHECK (status IN ('Valid', 'Expiring Soon', 'Expired')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id UUID NOT NULL REFERENCES learners(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  instructor_id UUID NOT NULL REFERENCES instructors(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  vehicle_id UUID REFERENCES vehicles(id) ON UPDATE CASCADE ON DELETE SET NULL,
  course_id UUID REFERENCES courses(id) ON UPDATE CASCADE ON DELETE SET NULL,
  lesson_type VARCHAR(120) NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Completed', 'Rescheduled', 'Cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_booking_time_range CHECK (end_time > start_time)
);

-- 9. Attendance Records
CREATE TABLE IF NOT EXISTS attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON UPDATE CASCADE ON DELETE SET NULL,
  learner_id UUID REFERENCES learners(id) ON UPDATE CASCADE ON DELETE SET NULL,
  instructor_id UUID REFERENCES instructors(id) ON UPDATE CASCADE ON DELETE SET NULL,
  user_id UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  attendance_scope VARCHAR(20) NOT NULL CHECK (attendance_scope IN ('LEARNER', 'EMPLOYEE')),
  attendance_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'ON_LEAVE')),
  remarks TEXT NOT NULL DEFAULT '',
  marked_by UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Payments
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id UUID NOT NULL REFERENCES learners(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  course_id UUID REFERENCES courses(id) ON UPDATE CASCADE ON DELETE SET NULL,
  course_name VARCHAR(120) NOT NULL,
  total_fee NUMERIC(12, 2) NOT NULL CHECK (total_fee >= 0),
  amount_paid NUMERIC(12, 2) NOT NULL CHECK (amount_paid >= 0),
  method VARCHAR(30) NOT NULL CHECK (method IN ('Card', 'Bank Transfer', 'Cash', 'UPI')),
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Paid', 'Partial', 'Pending', 'Refunded')),
  refund_status VARCHAR(20) NOT NULL DEFAULT 'None' CHECK (refund_status IN ('None', 'Requested', 'Processed')),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Leave Requests
CREATE TABLE IF NOT EXISTS leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  requester_role VARCHAR(20) NOT NULL CHECK (requester_role IN ('staff', 'instructor', 'learner')),
  assigned_instructor_id UUID REFERENCES instructors(id) ON UPDATE CASCADE ON DELETE SET NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  review_reason TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_leave_dates CHECK (to_date >= from_date)
);

-- 12. Licence Records
CREATE TABLE IF NOT EXISTS licence_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id UUID NOT NULL REFERENCES learners(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  licence_type VARCHAR(60) NOT NULL,
  application_status VARCHAR(30) NOT NULL DEFAULT 'Not Applied' CHECK (application_status IN ('Not Applied', 'Applied', 'Test Scheduled', 'Passed', 'Failed', 'Issued')),
  application_date DATE,
  test_date DATE,
  test_result VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (test_result IN ('Pending', 'Passed', 'Failed')),
  retest_status VARCHAR(30) NOT NULL DEFAULT 'Not Required' CHECK (retest_status IN ('Not Required', 'Eligible', 'Scheduled')),
  licence_number VARCHAR(60) NOT NULL DEFAULT '',
  expiry_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for frequently queried fields
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_learners_email ON learners(email);
CREATE INDEX IF NOT EXISTS idx_learners_primary_instructor ON learners(primary_instructor_id);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_instructor_date ON bookings(instructor_id, booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_vehicle_date ON bookings(vehicle_id, booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_learner ON bookings(learner_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_vehicle ON maintenance_records(vehicle_id, service_date);
CREATE INDEX IF NOT EXISTS idx_vehicle_docs_vehicle ON vehicle_documents(vehicle_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_records(attendance_date);
CREATE INDEX IF NOT EXISTS idx_payments_learner ON payments(learner_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_requester ON leave_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_licence_records_learner ON licence_records(learner_id);
