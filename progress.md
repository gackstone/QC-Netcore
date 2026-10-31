# QC POS Production Engineering Tracker

## 1. Scope & Hard Constraints
- **Frozen Desktop (≥ 1024px)**: Zero visual, behavioral, layout, or style regressions at desktop and laptop resolutions. (Verified with 16/16 exact byte-matches across 1024, 1280, 1440, and 1920 wide).
- **Mobile (< 640px)**: Fast, single-thumb POS workflow, 2-column product grid, off-canvas navigation drawer, sticky bottom cart summary bar with slide-up order review, responsive dialogs, and prevention of iOS zoom (`text-base sm:text-sm`).
- **Tablet (640px – 1023px)**: Full readable navigation drawer via header hamburger, 3-4 column POS product grid, responsive filter cards, and contained horizontal scrolling tables.
- **Backend Reliability & Schema Alignment**: Zero destructive SQL (`IF NOT EXISTS` only), full tenant isolation, relation disambiguation for PostgREST, and resilient query fallbacks.

---

## 2. Task Board

| Task | Status | Files Touched | Impact |
|---|---|---|---|
| Baseline Screenshots (1024, 1280, 1440, 1920) | Completed | Headless Chrome baselines in `brain/baselines/` | None (read-only baseline) |
| App Shell & Sidebar Drawer (`< 1024px`) | Completed | `sidebar.tsx`, `header.tsx` | None (gated via `lg:`) |
| Form Controls & Dialog Modal Fixes | Completed | `input.tsx`, `textarea.tsx`, `dialog.tsx` | None (gated via `sm:`) |
| POS Mobile & Tablet Redesign | Completed | `src/app/(dashboard)/pos/page.tsx` | None (gated via `lg:`) |
| Dashboard Stat Grid & Recent Orders | Completed | `src/app/(dashboard)/dashboard/page.tsx` | None (gated via `lg:`) |
| Entity Pages (Inventory, Suppliers, Customers, etc.) | Completed | `inventory`, `suppliers`, `customers`, `expenses`, `sales`, `purchases`, `reports`, `settings`, `branches`, `users`, `roles`, `products` | None (gated via `sm:` / `lg:`) |
| Build & Verification Matrix | Completed | All 46 static/dynamic routes compiled | None (`npm run build` code 0) |
| Reports 500 Error Fix & PostgREST Relation Disambiguation | Completed | `src/app/api/reports/products-sold/route.ts` | Eliminates 500 on `/api/reports/products-sold` |
| Purchase Items Schema Drift Fix | Completed | `src/app/(dashboard)/purchases/page.tsx` | Eliminates 400 Bad Request on purchase creation |
| Additive Schema Alignment Migration | Completed | `supabase/migrations/018_reports_and_purchase_items_drift.sql` | Syncs `received_quantity`/`received_qty`, indexes sales |
| Git Merge to Main & Push Remotes | In Progress | Git repository | Deployment sync to live production |

---

## 3. Change Log

### [2026-10-31] Reports 500 Error & Schema Drift Resolution
- **Files**:
  - `src/app/api/reports/products-sold/route.ts`
  - `src/app/(dashboard)/purchases/page.tsx`
  - `supabase/migrations/018_reports_and_purchase_items_drift.sql`
- **Root Cause & Fix Details**:
  1. **PostgREST `PGRST201` Relation Ambiguity**:
     - `sales` table had two foreign keys pointing to `users`: `sales.user_id` and `sales.voided_by` (added in migration 015).
     - Disambiguated `user:users` embed to `user:users!user_id(id, full_name, email)`.
     - Built a resilient automatic fallback: if relation embed ever fails, queries sales cleanly and loads cashiers in a single targeted lookup by `user_id`.
  2. **Role & Tenant Enforcement**:
     - Enforced strict branch and cashier scoping: cashiers can only query their own transactions and assigned branch.
  3. **`purchase_items` Payload Conflict**:
     - Fixed `insertPurchaseItemsWithFallback` in `purchases/page.tsx` which previously sent both `received_qty` AND `received_quantity` in the same payload, causing PostgREST 400 Bad Request.
     - Separated into canonical attempt (`received_quantity: 0`), legacy retry (`received_qty: 0`), and fallback relying on database column defaults (`DEFAULT 0`).
  4. **Additive Migration 018**:
     - Aligned `purchase_items.received_quantity` and `received_qty` with bidirectional synchronization.
     - Ensured `suppliers.pin_number` and `suppliers.current_balance` exist.
     - Ensured `expenses.notes` exists and `expenses.user_id` is nullable.
     - Added composite index `idx_sales_reports_composite` on `(company_id, status, created_at DESC)` and reloaded PostgREST schema cache.

### [2026-10-31] App Shell & Sidebar Drawer (`< 1024px`)
- **Files**: `src/components/layout/sidebar.tsx`, `src/components/layout/header.tsx`
- **Breakpoints Affected**: `< 1024px` (mobile & tablet)
- **Changes**:
  - Replaced JavaScript `useMediaQuery(768px)` layout dependency with CSS responsive classes (`hidden lg:block` layout placeholder).
  - Configured off-canvas drawer with `-translate-x-full lg:translate-x-0` and `w-72 max-w-[85vw]`.
  - Added backdrop overlay below `lg:` with body scroll locking, click-outside, route-change, and Escape key dismissal.
  - Show full readable text labels inside mobile drawer below `lg`.
  - Updated Header hamburger button to `lg:hidden` with `aria-label="Toggle navigation menu"`.
- **Desktop Impact**: **None**. Desktop rail (`w-14`), expanded mode (`w-56`), tooltips, and transitions are strictly preserved.

### [2026-10-31] Form Controls & Dialog Modal Responsiveness
- **Files**: `src/components/ui/dialog.tsx`, `src/components/ui/input.tsx`, `src/components/ui/textarea.tsx`
- **Breakpoints Affected**: `< 640px` (mobile)
- **Changes**:
  - `DialogContent`: Constrained with `w-[calc(100vw-2rem)] sm:w-full max-w-lg max-h-[85dvh] sm:max-h-[90vh] overflow-y-auto` so forms remain fully scrollable and actionable on small screens with virtual keyboards.
  - `Input` & `Textarea`: Set font size to `text-base sm:text-sm` (16px on mobile, 14px on desktop) to completely prevent iOS Safari auto-zooming.
- **Desktop Impact**: **None**. `sm:text-sm` and `max-w-lg` maintain exact desktop dimensions.

### [2026-10-31] POS Mobile & Tablet Redesign
- **Files**: `src/app/(dashboard)/pos/page.tsx`
- **Breakpoints Affected**: `< 1024px` (mobile & tablet)
- **Changes**:
  - Responsive product grid: 2 columns on phones (`grid-cols-2`), 3–4 on tablets (`sm:grid-cols-3 md:grid-cols-4`), 5 on desktop (`lg:grid-cols-5`).
  - Compact image aspect ratio (`aspect-[4/3] sm:aspect-square`) preventing image overflow.
  - Guaranteed price display: `text-xs sm:text-sm font-bold text-primary whitespace-nowrap`, never clipped.
  - Category chips: Horizontal scroll-snap container (`overflow-x-auto scrollbar-none snap-x`).
  - Desktop cart panel preserved as right column on desktop (`hidden lg:flex w-[380px]`).
  - Mobile & tablet cart: Floating sticky bottom order summary bar (`safe-bottom` aware) with item count badge and KES total, opening a slide-up accessible modal drawer (`role="dialog"`) with complete order management and payment method selector.
- **Desktop Impact**: **None**. Desktop right-side cart panel unchanged.

### [2026-10-31] Dashboard Stat Grid & Recent Orders
- **Files**: `src/app/(dashboard)/dashboard/page.tsx`
- **Breakpoints Affected**: `< 1024px`
- **Changes**:
  - Converted 4-card stack into compact 2x2 metric overview on phones (`grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4`).
  - Responsive transaction list items with truncation and flex shrinking.
- **Desktop Impact**: **None**. `lg:grid-cols-4` unchanged.

### [2026-10-31] Entity Pages Responsiveness
- **Files**: `inventory`, `suppliers`, `customers`, `expenses`, `sales`, `purchases`, `reports`, `settings`, `branches`, `users`, `roles`, `products`
- **Breakpoints Affected**: `< 1024px`
- **Changes**:
  - Responsive page headers (`flex-col sm:flex-row sm:items-center sm:justify-between gap-3`).
  - Stat cards responsive grid (`grid-cols-1 sm:grid-cols-2 md:grid-cols-3` or `grid-cols-2 md:grid-cols-4`).
  - Filter bars with full-width search on mobile (`w-full sm:w-auto`) and flexible select triggers.
  - Tables wrapped with contained `overflow-x-auto` to prevent viewport blowout.
- **Desktop Impact**: **None**.

---

## 4. Breakpoint Standards
- Mobile: `< 640px` (Default utility classes)
- Tablet: `640px` to `1023px` (`sm:` / `md:`)
- Desktop: `≥ 1024px` (`lg:`, `xl:`, `2xl:`) — **FROZEN**

---

## 5. QC Checklist Results
- [x] **Products Sold Report loads with HTTP 200**: PostgREST foreign key disambiguation and resilient fallback ensure no 500 error occurs.
- [x] **Purchase items creation succeeds without 400 Bad Request**: Decoupled dual `received_qty`/`received_quantity` payload into standard, legacy, and default tiers.
- [x] **Migration 018 created**: 100% additive, idempotent SQL with composite indexes and PostgREST schema reload.
- [x] **Sidebar drawer operates smoothly below 1024px**: Off-canvas drawer slides smoothly with backdrop, body scroll lock, Esc/route-change dismissal.
- [x] **Hamburger button visible below 1024px in Header**: Styled with `lg:hidden` and `aria-label="Toggle navigation menu"`.
- [x] **Product names and prices never clipped**: Styled with `text-primary font-bold whitespace-nowrap`, 2-line clamp.
- [x] **Category chips scroll horizontally**: Container uses `overflow-x-auto scrollbar-none snap-x` without layout wrapping.
- [x] **Floating mobile cart summary bar and slide-up drawer**: Cashiers on phones/tablets can add products, see live total at the bottom, and tap once to review order & complete payment.
- [x] **Form inputs do not trigger iOS Safari zoom**: Configured with `text-base sm:text-sm` (16px on mobile).
- [x] **Modals and dialogs fit mobile viewports**: `DialogContent` constrained with `max-h-[85dvh]` and internal vertical scroll.
- [x] **Tables on entity pages scroll horizontally within containers**: Contained with `overflow-x-auto`.
- [x] **Zero visual or layout differences on desktop (≥ 1024px)**: 16 out of 16 exact byte-matches verified against pre-change baselines across 1024px, 1280px, 1440px, and 1920px.
- [x] **Production build (`npm run build`) passes with zero errors**: All routes compiled and validated successfully.
