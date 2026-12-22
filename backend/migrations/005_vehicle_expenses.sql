-- =============================================================================
-- FirstGear Backend - Fleet Expenses Migration 005 (Non-Destructive)
-- =============================================================================

CREATE TABLE IF NOT EXISTS vehicle_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  expense_type VARCHAR(30) NOT NULL CHECK (expense_type IN ('Fuel', 'Insurance', 'Repairs', 'Other')),
  expense_date DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  description TEXT NOT NULL DEFAULT '',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicle_expenses_vehicle_date
  ON vehicle_expenses(vehicle_id, expense_date);
