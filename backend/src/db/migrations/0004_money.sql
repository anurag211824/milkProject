-- 0004_money.sql: support for Phase 3 money workflows.

-- A payment receipt message must know its payment, so a failed one can be retried.
ALTER TABLE message_logs ADD COLUMN payment_id integer REFERENCES payments(id);
CREATE INDEX ix_message_logs_payment ON message_logs (payment_id);

-- Advances (payments without a bill) are applied to the customer's next bill when it is generated.
-- auto_applied marks those links so cancelling that bill turns them back into advances.
ALTER TABLE payments ADD COLUMN auto_applied boolean NOT NULL DEFAULT false;

-- Bill numbers are generated per month (MILK-YYYY-MM-NNN); look them up by prefix quickly.
CREATE INDEX ix_bills_number_prefix ON bills (bill_number varchar_pattern_ops);
