-- =============================================================================
-- FirstGear Backend - Schema Reconciliation Migration 002 (Non-Destructive)
-- =============================================================================

-- 1. Learners: add missing registration & course preference fields
ALTER TABLE learners
  ADD COLUMN IF NOT EXISTS date_of_birth DATE,
  ADD COLUMN IF NOT EXISTS transmission_preference VARCHAR(20),
  ADD COLUMN IF NOT EXISTS preferred_start_date DATE;

-- 2. Instructors: add missing qualification field
ALTER TABLE instructors
  ADD COLUMN IF NOT EXISTS qualification VARCHAR(150) NOT NULL DEFAULT '';

-- 3. Vehicles: add service date & live GPS tracking fields
ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS last_service_date DATE,
  ADD COLUMN IF NOT EXISTS next_service_date DATE,
  ADD COLUMN IF NOT EXISTS live_location VARCHAR(180),
  ADD COLUMN IF NOT EXISTS lat NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS lng NUMERIC(9, 6);

-- 4. Maintenance Records: add start/completion dates & remarks
ALTER TABLE maintenance_records
  ADD COLUMN IF NOT EXISTS start_date DATE,
  ADD COLUMN IF NOT EXISTS expected_completion_date DATE,
  ADD COLUMN IF NOT EXISTS actual_completion_date DATE,
  ADD COLUMN IF NOT EXISTS remarks TEXT NOT NULL DEFAULT '';

-- 5. Vehicle Documents: add uploaded file_name
ALTER TABLE vehicle_documents
  ADD COLUMN IF NOT EXISTS file_name VARCHAR(255);

-- 6. Leave Requests: add decision history & admin override metadata, and allow 'Cancelled'
ALTER TABLE leave_requests
  ADD COLUMN IF NOT EXISTS decision_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS admin_override BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS admin_override_reason TEXT NOT NULL DEFAULT '';

ALTER TABLE leave_requests
  DROP CONSTRAINT IF EXISTS leave_requests_status_check;

ALTER TABLE leave_requests
  ADD CONSTRAINT leave_requests_status_check
  CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled'));

-- 7. Licence Records: align application_status constraint with both DB and UI statuses
ALTER TABLE licence_records
  DROP CONSTRAINT IF EXISTS licence_records_application_status_check;

ALTER TABLE licence_records
  ADD CONSTRAINT licence_records_application_status_check
  CHECK (application_status IN (
    'Not Applied', 'Applied', 'Submitted', 'Verified',
    'Test Scheduled', 'Passed', 'Failed', 'Approved', 'Issued'
  ));

-- 8. Attendance Records: add course_name & lesson_time for slot-based attendance
ALTER TABLE attendance_records
  ADD COLUMN IF NOT EXISTS course_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS lesson_time VARCHAR(60);

-- 9. Lesson Records: create table for Instructor lesson evaluations
CREATE TABLE IF NOT EXISTS lesson_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  instructor_id UUID NOT NULL REFERENCES instructors(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  learner_id UUID NOT NULL REFERENCES learners(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  topics TEXT NOT NULL DEFAULT '',
  skill_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  remarks TEXT NOT NULL DEFAULT '',
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lesson_records_instructor ON lesson_records(instructor_id);
CREATE INDEX IF NOT EXISTS idx_lesson_records_learner ON lesson_records(learner_id);

-- 10. Backfill bookings.course_id from verified learner.course_id where NULL
UPDATE bookings b
SET course_id = l.course_id
FROM learners l
WHERE b.learner_id = l.id
  AND b.course_id IS NULL
  AND l.course_id IS NOT NULL;
