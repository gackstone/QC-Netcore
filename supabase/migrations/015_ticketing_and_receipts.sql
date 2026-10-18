-- ============================================================
-- 015_ticketing_and_receipts.sql
-- Quantum POS – Server-side Atomic Ticketing & Receipt System
-- ============================================================

-- 1. Atomic Sequence Tracking Table scoped per Tenant & Branch
CREATE TABLE IF NOT EXISTS ticket_sequences (
    company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    branch_id   UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    period_key  TEXT NOT NULL, -- e.g. 'YYYYMMDD' (daily sequence) or 'GLOBAL'
    current_val BIGINT NOT NULL DEFAULT 0,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (company_id, branch_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_ticket_sequences_company_branch 
    ON ticket_sequences (company_id, branch_id);

-- 2. Add ticketing, idempotency, reprint, and void fields to sales
ALTER TABLE sales
    ADD COLUMN IF NOT EXISTS ticket_number TEXT,
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
    ADD COLUMN IF NOT EXISTS reprint_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS parent_sale_id UUID REFERENCES sales(id),
    ADD COLUMN IF NOT EXISTS void_reason TEXT,
    ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES users(id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_company_ticket 
    ON sales (company_id, ticket_number) 
    WHERE deleted_at IS NULL AND ticket_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_idempotency 
    ON sales (company_id, idempotency_key) 
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sales_parent_sale_id 
    ON sales (parent_sale_id);

-- 3. Atomic Sequence Generation Function with Row-Level Lock
CREATE OR REPLACE FUNCTION get_next_ticket_number(
    p_company_id UUID,
    p_branch_id UUID,
    p_period_key TEXT,
    p_prefix TEXT DEFAULT 'TKT',
    p_seq_length INTEGER DEFAULT 4,
    p_include_time BOOLEAN DEFAULT FALSE
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_next_val BIGINT;
    v_seq_str TEXT;
    v_ticket_ref TEXT;
    v_time_segment TEXT := '';
BEGIN
    -- Atomically insert or increment with row-level locking
    INSERT INTO ticket_sequences (company_id, branch_id, period_key, current_val, updated_at)
    VALUES (p_company_id, p_branch_id, p_period_key, 1, NOW())
    ON CONFLICT (company_id, branch_id, period_key)
    DO UPDATE SET 
        current_val = ticket_sequences.current_val + 1,
        updated_at = NOW()
    RETURNING current_val INTO v_next_val;

    -- Pad sequence to configured length (e.g., 0001)
    v_seq_str := LPAD(v_next_val::TEXT, GREATEST(p_seq_length, 3), '0');

    -- Optional time segment (HHMM)
    IF p_include_time THEN
        v_time_segment := '-' || TO_CHAR(NOW(), 'HH24MI');
    END IF;

    -- Construct configurable ticket reference
    IF p_period_key IS NOT NULL AND p_period_key <> '' AND p_period_key <> 'GLOBAL' THEN
        v_ticket_ref := p_prefix || '-' || p_period_key || v_time_segment || '-' || v_seq_str;
    ELSE
        v_ticket_ref := p_prefix || v_time_segment || '-' || v_seq_str;
    END IF;

    RETURN v_ticket_ref;
END;
$$;
