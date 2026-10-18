-- ============================================================
-- 015_ticketing_and_receipts_rollback.sql
-- Rollback for Quantum POS Ticketing & Receipt System
-- ============================================================

DROP FUNCTION IF EXISTS get_next_ticket_number(UUID, UUID, TEXT, TEXT, INTEGER, BOOLEAN);
DROP TABLE IF EXISTS ticket_sequences CASCADE;
DROP INDEX IF EXISTS idx_sales_company_ticket;
DROP INDEX IF EXISTS idx_sales_idempotency;
DROP INDEX IF EXISTS idx_sales_parent_sale_id;

ALTER TABLE sales
    DROP COLUMN IF EXISTS ticket_number,
    DROP COLUMN IF EXISTS idempotency_key,
    DROP COLUMN IF EXISTS reprint_count,
    DROP COLUMN IF EXISTS parent_sale_id,
    DROP COLUMN IF EXISTS void_reason,
    DROP COLUMN IF EXISTS voided_at,
    DROP COLUMN IF EXISTS voided_by;
