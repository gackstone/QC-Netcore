-- =============================================================================
-- Migration 018: Performance Indexes for Reporting & Checkout
-- =============================================================================
-- Purpose:
--   Accelerates /api/reports/products-sold, POS checkout, and sales aggregations.
--   Prevents table-scan locks and connection timeouts on high-volume tables.
-- =============================================================================

-- 1. Composite index for multi-tenant sales report queries
CREATE INDEX IF NOT EXISTS idx_sales_reports_composite
  ON public.sales (company_id, status, created_at DESC)
  WHERE deleted_at IS NULL;

-- 2. Index on branch_id for branch-filtered reports
CREATE INDEX IF NOT EXISTS idx_sales_branch_created_at
  ON public.sales (branch_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- 3. Foreign key join index on sale_items
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id
  ON public.sale_items (sale_id);

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
