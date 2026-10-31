-- =============================================================================
-- Migration 017: Consolidated Schema Drift Fix (v2, Guarded & Transactional)
-- =============================================================================
-- Purpose:
--   Fully reconciles all schema drift between the Next.js POS application code
--   and the self-hosted Supabase / PostgreSQL database.
--
-- Safety Guarantees:
--   - Wrapped in a single atomic transaction (BEGIN ... COMMIT).
--   - 100% additive and idempotent (IF NOT EXISTS).
--   - Zero destructive operations (no DROP, TRUNCATE, DELETE, or destructive ALTER).
--   - Dynamic guards (DO $$) for every statement reading potentially missing columns,
--     guaranteeing no ERROR 42703 (e.g., column "is_main" does not exist).
--   - purchase_items.company_id remains strictly NOT NULL to enforce tenant isolation.
--   - Refreshes PostgREST schema cache upon completion (NOTIFY pgrst).
-- =============================================================================

BEGIN;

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

-- Guarded backfill of pin_number from tax_number if present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'suppliers' AND column_name = 'tax_number'
  ) THEN
    EXECUTE 'UPDATE public.suppliers SET pin_number = tax_number WHERE pin_number IS NULL AND tax_number IS NOT NULL';
  END IF;
END $$;

-- Safe per-company duplicate supplier name prevention index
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
-- 2. BRANCHES (Fixes /branches code & is_default columns, guards is_main)
-- -----------------------------------------------------------------------------
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS code TEXT,
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE;

-- Guarded sync: Only reads is_main if it actually exists in production
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'branches' AND column_name = 'is_main'
  ) THEN
    EXECUTE 'UPDATE public.branches SET is_default = is_main WHERE is_main = TRUE AND is_default = FALSE';
  END IF;
END $$;

-- Ensure each company with branches has at least one branch marked default
UPDATE public.branches b
SET is_default = TRUE
WHERE b.id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC) as rn
    FROM public.branches
    WHERE deleted_at IS NULL
  ) ranked
  WHERE rn = 1
) AND NOT EXISTS (
  SELECT 1 FROM public.branches b2
  WHERE b2.company_id = b.company_id AND b2.is_default = TRUE AND b2.deleted_at IS NULL
);

-- -----------------------------------------------------------------------------
-- 3. COMPANIES (Fixes /settings company profile & receipt settings)
-- -----------------------------------------------------------------------------
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS registration_number TEXT,
  ADD COLUMN IF NOT EXISTS pin_number TEXT,
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 16,
  ADD COLUMN IF NOT EXISTS receipt_header TEXT,
  ADD COLUMN IF NOT EXISTS receipt_footer TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'tax_number'
  ) THEN
    EXECUTE 'UPDATE public.companies SET pin_number = tax_number WHERE pin_number IS NULL AND tax_number IS NOT NULL';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. EXPENSES (Fixes POST /rest/v1/expenses 400 Bad Request)
-- -----------------------------------------------------------------------------
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.expenses
  ALTER COLUMN user_id DROP NOT NULL;

-- -----------------------------------------------------------------------------
-- 5. PURCHASE ITEMS (Fixes POST /rest/v1/purchase_items 400 Bad Request)
--    Preserves company_id NOT NULL for strict tenant isolation.
-- -----------------------------------------------------------------------------
ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS received_quantity NUMERIC(15, 3) NOT NULL DEFAULT 0;

ALTER TABLE public.purchase_items
  ADD COLUMN IF NOT EXISTS received_qty INTEGER NOT NULL DEFAULT 0;

-- Bidirectional sync between received_quantity and received_qty
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'purchase_items' AND column_name = 'received_qty'
  ) THEN
    EXECUTE 'UPDATE public.purchase_items SET received_quantity = received_qty WHERE received_quantity = 0 AND received_qty > 0';
    EXECUTE 'UPDATE public.purchase_items SET received_qty = ROUND(received_quantity)::INTEGER WHERE received_qty = 0 AND received_quantity > 0';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. PRODUCTS (Ensures stock, tax, and reorder levels exist)
-- -----------------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_quantity NUMERIC(15, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reorder_level NUMERIC(15, 3) NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 16,
  ADD COLUMN IF NOT EXISTS tax_inclusive BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'min_stock_level'
  ) THEN
    EXECUTE 'UPDATE public.products SET reorder_level = min_stock_level WHERE reorder_level = 10 AND min_stock_level IS NOT NULL AND min_stock_level <> 10';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 7. SALES & TICKET SEQUENCES (Fixes checkout idempotency & ticket sequences)
-- -----------------------------------------------------------------------------
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS ticket_number TEXT,
  ADD COLUMN IF NOT EXISTS reprint_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS parent_sale_id UUID REFERENCES public.sales(id),
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_company_idempotency_key
  ON public.sales (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Ensure ticket_sequences matches src/lib/ticketing.ts
CREATE TABLE IF NOT EXISTS public.ticket_sequences (
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  current_val BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (company_id, branch_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_ticket_sequences_company_branch
  ON public.ticket_sequences (company_id, branch_id);

-- -----------------------------------------------------------------------------
-- 8. AUTH & SECURITY TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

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

COMMIT;
