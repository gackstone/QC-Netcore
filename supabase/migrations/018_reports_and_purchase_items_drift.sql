-- =============================================================================
-- Migration 018: Additive Schema Alignment & Performance Indexing
-- Fixes:
--   1. purchase_items: Align received_quantity and received_qty
--   2. suppliers: Ensure pin_number & current_balance exist
--   3. expenses: Ensure notes exists & user_id is nullable
--   4. sales: Ensure idempotency_key & composite indexing for reports
--   5. Reload PostgREST schema cache
-- =============================================================================

-- 1. PURCHASE ITEMS
ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS received_quantity NUMERIC(15, 3) NOT NULL DEFAULT 0;

ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS received_qty INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.purchase_items
  ALTER COLUMN company_id DROP NOT NULL;

-- Sync values between both columns safely
UPDATE public.purchase_items
SET received_quantity = received_qty
WHERE received_quantity = 0 AND received_qty > 0;

UPDATE public.purchase_items
SET received_qty = ROUND(received_quantity)::INTEGER
WHERE received_qty = 0 AND received_quantity > 0;

-- 2. SUPPLIERS
ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS pin_number TEXT,
  ADD COLUMN IF NOT EXISTS current_balance NUMERIC(15, 2) NOT NULL DEFAULT 0;

UPDATE public.suppliers
SET pin_number = tax_number
WHERE pin_number IS NULL AND tax_number IS NOT NULL;

-- 3. EXPENSES
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.expenses
  ALTER COLUMN user_id DROP NOT NULL;

-- 4. SALES IDEMPOTENCY & REPORTING PERFORMANCE
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_idempotency_key
  ON public.sales (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sales_reports_composite
  ON public.sales (company_id, status, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id
  ON public.sale_items (sale_id);

-- 5. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
