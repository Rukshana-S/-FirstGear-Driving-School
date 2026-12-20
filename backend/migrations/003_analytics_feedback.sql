-- =============================================================================
-- FirstGear Intelligence - Learner Feedback Table (Non-Destructive)
-- =============================================================================

CREATE TABLE IF NOT EXISTS learner_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON UPDATE CASCADE ON DELETE SET NULL,
  instructor_id UUID NOT NULL REFERENCES instructors(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  learner_id UUID NOT NULL REFERENCES learners(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learner_feedback_instructor ON learner_feedback(instructor_id);
CREATE INDEX IF NOT EXISTS idx_learner_feedback_created_at ON learner_feedback(created_at);
