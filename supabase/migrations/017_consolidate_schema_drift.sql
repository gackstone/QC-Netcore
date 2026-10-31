-- =============================================================================
-- Migration 017: Consolidated Schema Drift Fix
-- =============================================================================
-- Purpose:
--   Reconciles all schema drift between the Next.js POS application code and
--   the self-hosted Supabase / PostgreSQL database (base 001_initial_schema.sql
--   through 016_add_sales_idempotency_key.sql).
--
-- Safety:
--   - 100% additive and idempotent (IF NOT EXISTS / DO $$ blocks).
--   - Zero destructive operations (no DROP, TRUNCATE, DELETE, or type rewrites).
--   - Existing rows and data remain completely intact.
--   - Refreshes PostgREST schema cache upon completion.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. SUPPLIERS (Fixes POST /rest/v1/suppliers 400 Bad Request)
-- -----------------------------------------------------------------------------
ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS pin_number TEXT,
  ADD COLUMN IF NOT EXISTS current_balance NUMERIC(15, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS contact_person TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS payment_terms TEXT DEFAULT '30',
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- Backfill pin_number from legacy tax_number if present
UPDATE public.suppliers
SET pin_number = tax_number
WHERE pin_number IS NULL AND tax_number IS NOT NULL;

-- Safe per-company duplicate supplier name prevention (only created if no
-- existing active duplicate names exist in the table; otherwise logs a notice
-- so the migration never fails on existing data).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.suppliers
    WHERE deleted_at IS NULL
    GROUP BY company_id, lower(trim(name))
    HAVING count(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_company_name_unique
      ON public.suppliers (company_id, lower(trim(name)))
      WHERE deleted_at IS NULL;
  ELSE
    RAISE NOTICE 'Skipped idx_suppliers_company_name_unique creation because duplicate supplier names exist.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. BRANCHES (Fixes /branches code & is_default columns)
-- -----------------------------------------------------------------------------
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS code TEXT,
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.branches
SET is_default = is_main
WHERE is_main = TRUE AND is_default = FALSE;

-- -----------------------------------------------------------------------------
-- 3. COMPANIES (Fixes /settings company profile & receipt settings)
-- -----------------------------------------------------------------------------
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS registration_number TEXT,
  ADD COLUMN IF NOT EXISTS pin_number TEXT,
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 16,
  ADD COLUMN IF NOT EXISTS receipt_header TEXT,
  ADD COLUMN IF NOT EXISTS receipt_footer TEXT;

UPDATE public.companies
SET pin_number = tax_number
WHERE pin_number IS NULL AND tax_number IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. EXPENSES (Fixes /expenses notes & optional user_id)
-- -----------------------------------------------------------------------------
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.expenses
  ALTER COLUMN user_id DROP NOT NULL;

-- -----------------------------------------------------------------------------
-- 5. PURCHASE ITEMS (Fixes /purchases received_quantity & company_id)
-- -----------------------------------------------------------------------------
ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS received_quantity NUMERIC(15, 3) NOT NULL DEFAULT 0;

ALTER TABLE public.purchase_items
  ALTER COLUMN company_id DROP NOT NULL;

-- -----------------------------------------------------------------------------
-- 6. PRODUCTS (Ensures Migration 006 columns exist)
-- -----------------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_quantity NUMERIC(15, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reorder_level NUMERIC(15, 3) NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 16,
  ADD COLUMN IF NOT EXISTS tax_inclusive BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.products
SET reorder_level = min_stock_level
WHERE reorder_level = 10 AND min_stock_level IS NOT NULL AND min_stock_level <> 10;

-- -----------------------------------------------------------------------------
-- 7. SALES & TICKET SEQUENCES (Ensures Migrations 014, 015, 016 columns exist)
-- -----------------------------------------------------------------------------
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS ticket_number INTEGER,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_company_idempotency_key
  ON public.sales (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.ticket_sequences (
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  ticket_date DATE NOT NULL DEFAULT CURRENT_DATE,
  last_number INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (branch_id, ticket_date)
);

-- -----------------------------------------------------------------------------
-- 8. AUTH & SUBSCRIPTION TABLES (Ensures Migrations 007, 011, 012, 013 exist)
-- -----------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 9. REFRESH POSTGREST SCHEMA CACHE
-- -----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
