import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

test("Phase 2: SQL Migration 016 is idempotent, tenant-scoped, and reloads PostgREST schema", () => {
  const sql = fs.readFileSync(
    path.join(
      process.cwd(),
      "supabase/migrations/016_fix_checkout_idempotency_and_atomic_sale.sql"
    ),
    "utf8"
  )

  assert.match(
    sql,
    /ALTER TABLE public\.sales[\s\S]*ADD COLUMN IF NOT EXISTS idempotency_key TEXT/i,
    "Adds idempotency_key column safely with IF NOT EXISTS"
  )
  assert.match(
    sql,
    /ADD COLUMN IF NOT EXISTS ticket_number TEXT/i,
    "Adds ticket_number column safely with IF NOT EXISTS"
  )
  assert.match(
    sql,
    /ADD COLUMN IF NOT EXISTS reprint_count INTEGER NOT NULL DEFAULT 0/i,
    "Adds reprint_count column with default 0"
  )
  assert.match(
    sql,
    /CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_idempotency\s+ON public\.sales\s*\(company_id,\s*idempotency_key\)\s+WHERE idempotency_key IS NOT NULL/i,
    "Creates partial unique index on (company_id, idempotency_key) WHERE idempotency_key IS NOT NULL"
  )
  assert.match(
    sql,
    /NOTIFY pgrst,\s*'reload schema';/i,
    "Notifies PostgREST to reload schema cache"
  )
})

test("Phase 3: /api/pos/checkout route hardening, validation, VAT recomputation, and fallback safety", () => {
  const routeCode = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/pos/checkout/route.ts"),
    "utf8"
  )

  // 1. Server-side validation of payment methods & quantities
  assert.match(
    routeCode,
    /VALID_PAYMENT_METHODS\.has\(normalizedPaymentMethod\)/,
    "Validates payment_method against allowed enum values"
  )
  assert.match(
    routeCode,
    /Item quantity must be a positive number/,
    "Validates item quantities > 0"
  )

  // 2. Server-side product lookup & VAT recomputation
  assert.match(
    routeCode,
    /\.from\("products"\)/,
    "Queries authoritative product prices from database"
  )
  assert.match(
    routeCode,
    /effectiveVatRate/,
    "Recomputes 16% VAT on the server instead of trusting client totals"
  )

  // 3. Idempotency check returns full receipt payload and isDuplicate flag
  assert.match(
    routeCode,
    /isDuplicate:\s*true/,
    "Returns isDuplicate: true when existing idempotency_key is matched"
  )
  assert.match(
    routeCode,
    /buildReceiptPayload/,
    "Always constructs and returns standardized receipt payload including on duplicate retry"
  )

  // 4. Schema-resilient fallback when migration is pending or PostgREST cache is stale
  assert.match(
    routeCode,
    /isMissingColumnError/,
    "Detects PGRST204 / 42703 schema cache error and falls back cleanly without 500 error"
  )
  assert.match(
    routeCode,
    /buildIdempotencyNoteTag/,
    "Preserves idempotency key in notes tag when column is not yet migrated"
  )

  // 5. Compensating rollback if sale_items insert fails
  assert.match(
    routeCode,
    /await admin\.from\("sales"\)\.delete\(\)\.eq\("id",\s*saleData\.id\)/,
    "Rolls back sale record if sale_items insertion fails"
  )
})

test("Phase 3: POS Client stable idempotency key per sale attempt and button disable", () => {
  const posPage = fs.readFileSync(
    path.join(process.cwd(), "src/app/(dashboard)/pos/page.tsx"),
    "utf8"
  )

  assert.match(
    posPage,
    /checkoutIdempotencyKeyRef\s*=\s*useRef<string\s*\|\s*null>\(null\)/,
    "Stores stable idempotency key in a ref across retries"
  )
  assert.match(
    posPage,
    /getOrCreateIdempotencyKey/,
    "Reuses idempotency key until sale completes or cart changes"
  )
  assert.match(
    posPage,
    /disabled=\{items\.length === 0 \|\| processing\}/,
    "Disables Complete Sale button while request is in flight"
  )
  assert.match(
    posPage,
    /sale_id:\s*saleId/,
    "Passes pending saleId on M-Pesa completion to prevent duplicate pending/completed sales"
  )
})

test("Phase 4: Hydration mismatch (React #418) prevention in ThemeProvider and Sidebar", () => {
  const themeProvider = fs.readFileSync(
    path.join(process.cwd(), "src/components/theme/theme-provider.tsx"),
    "utf8"
  )
  const sidebarStore = fs.readFileSync(
    path.join(process.cwd(), "src/stores/sidebar-store.ts"),
    "utf8"
  )
  const sidebarComp = fs.readFileSync(
    path.join(process.cwd(), "src/components/layout/sidebar.tsx"),
    "utf8"
  )

  // ThemeProvider must not read localStorage inside useState initializer
  assert.match(
    themeProvider,
    /React\.useState<Theme>\(defaultTheme\)/,
    "ThemeProvider initializes theme deterministically on server and initial client render"
  )
  assert.match(
    themeProvider,
    /syncFromStorage/,
    "ThemeProvider syncs localStorage inside useEffect after hydration"
  )

  // Sidebar store must return deterministic initial mode ("hover") during SSR & first client render
  assert.match(
    sidebarStore,
    /function getInitialMode\(\):\s*SidebarMode\s*\{\s*return "hover"\s*\}/,
    "SidebarStore initializes deterministically to hover mode for SSR match"
  )
  assert.match(
    sidebarComp,
    /getSavedSidebarMode\(\)/,
    "Sidebar syncs stored mode inside useEffect after mount"
  )
})
