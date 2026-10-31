-- ============================================================
-- 016_fix_checkout_idempotency_and_atomic_sale.sql
-- Safe, idempotent migration for production POS checkout
-- ============================================================

-- 1. Ensure ticket_sequences table exists (scoped per company_id & branch_id)
CREATE TABLE IF NOT EXISTS public.ticket_sequences (
    company_id  UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    branch_id   UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    period_key  TEXT NOT NULL,
    current_val BIGINT NOT NULL DEFAULT 0,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (company_id, branch_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_ticket_sequences_company_branch
    ON public.ticket_sequences (company_id, branch_id);

ALTER TABLE public.ticket_sequences ENABLE ROW LEVEL SECURITY;

-- 2. Add missing ticketing, idempotency, reprint, and void columns to public.sales
ALTER TABLE public.sales
    ADD COLUMN IF NOT EXISTS ticket_number TEXT,
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
    ADD COLUMN IF NOT EXISTS reprint_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS parent_sale_id UUID REFERENCES public.sales(id),
    ADD COLUMN IF NOT EXISTS void_reason TEXT,
    ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES public.users(id);

-- 3. Add pin_number to public.companies if missing (used by checkout & receipt settings)
ALTER TABLE public.companies
    ADD COLUMN IF NOT EXISTS pin_number TEXT;

-- 4. Create partial UNIQUE indexes on public.sales (existing NULL rows are unaffected)
CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_company_ticket
    ON public.sales (company_id, ticket_number)
    WHERE deleted_at IS NULL AND ticket_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_idempotency
    ON public.sales (company_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sales_parent_sale_id
    ON public.sales (parent_sale_id);

-- 5. Atomic Ticket Sequence Generator Function
CREATE OR REPLACE FUNCTION public.get_next_ticket_number(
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
    INSERT INTO public.ticket_sequences (company_id, branch_id, period_key, current_val, updated_at)
    VALUES (p_company_id, p_branch_id, p_period_key, 1, NOW())
    ON CONFLICT (company_id, branch_id, period_key)
    DO UPDATE SET
        current_val = public.ticket_sequences.current_val + 1,
        updated_at = NOW()
    RETURNING current_val INTO v_next_val;

    v_seq_str := LPAD(v_next_val::TEXT, GREATEST(p_seq_length, 3), '0');

    IF p_include_time THEN
        v_time_segment := '-' || TO_CHAR(NOW(), 'HH24MI');
    END IF;

    IF p_period_key IS NOT NULL AND p_period_key <> '' AND p_period_key <> 'GLOBAL' THEN
        v_ticket_ref := p_prefix || '-' || p_period_key || v_time_segment || '-' || v_seq_str;
    ELSE
        v_ticket_ref := p_prefix || v_time_segment || '-' || v_seq_str;
    END IF;

    RETURN v_ticket_ref;
END;
$$;

-- 6. Reload PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
