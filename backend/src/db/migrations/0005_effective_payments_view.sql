-- 0005_effective_payments_view.sql: views expand "p.*" when created, so re-create the view
-- to include payments.auto_applied (added in 0004).
CREATE OR REPLACE VIEW effective_payments AS
SELECT p.* FROM payments p
WHERE NOT EXISTS (SELECT 1 FROM payment_reversals r WHERE r.payment_id = p.id);
