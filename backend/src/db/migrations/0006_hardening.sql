-- 0006_hardening.sql: indexes for dashboards, reports, the activity log and clean-up jobs. Additive only.

-- Money received by date (collections, profit and loss, dashboard) and per person (staff work report).
CREATE INDEX IF NOT EXISTS ix_payments_paid_on ON payments (paid_on);
CREATE INDEX IF NOT EXISTS ix_payments_received_by ON payments (received_by, paid_on);

-- Staff pay by payment date (profit and loss, dashboard costs).
CREATE INDEX IF NOT EXISTS ix_emp_payments_paid_on ON employee_payments (paid_on);

-- Attendance for one day or month across everyone (day sheet, monthly report, dashboard).
CREATE INDEX IF NOT EXISTS ix_attendance_date ON employee_attendance (attendance_date);

-- Work done per person (staff work report, delivery history).
CREATE INDEX IF NOT EXISTS ix_entries_delivered_by ON daily_entries (delivered_by, entry_date) WHERE delivered_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_milk_records_recorded_by ON daily_milk_records (recorded_by, record_date);

-- Bills made in a period (billing report).
CREATE INDEX IF NOT EXISTS ix_bills_generated_at ON bills (generated_at);

-- Activity log filters.
CREATE INDEX IF NOT EXISTS ix_audit_actor ON audit_logs (actor_id, created_at);
CREATE INDEX IF NOT EXISTS ix_audit_action ON audit_logs (action);

-- Clean-up of expired tokens and idempotency keys.
CREATE INDEX IF NOT EXISTS ix_refresh_tokens_expires ON refresh_tokens (expires_at);
CREATE INDEX IF NOT EXISTS ix_reset_tokens_expires ON password_reset_tokens (expires_at);
CREATE INDEX IF NOT EXISTS ix_idempotency_created ON idempotency_keys (created_at);
