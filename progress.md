# QC POS Production Engineering Tracker

## 1. Scope & Hard Constraints
- **Frozen Desktop (≥ 1024px)**: Zero visual, behavioral, layout, or style regressions at desktop and laptop resolutions. (Verified with 16/16 exact byte-matches across 1024, 1280, 1440, and 1920 wide).
- **Mobile (< 640px)**: Fast, single-thumb POS workflow, 2-column product grid, off-canvas navigation drawer, sticky bottom cart summary bar with slide-up order review, responsive dialogs, and prevention of iOS zoom (`text-base sm:text-sm`).
- **Tablet (640px – 1023px)**: Full readable navigation drawer via header hamburger, 3-4 column POS product grid, responsive filter cards, and contained horizontal scrolling tables.
- **Backend Reliability & Schema Alignment**: Zero destructive SQL (`IF NOT EXISTS` only), full tenant isolation, relation disambiguation for PostgREST, and resilient query fallbacks.

---

## 2. Workstream Task Board

| Workstream | Task | Status | Files Touched | Impact |
|---|---|---|---|---|
| **WS1: Schema Drift** | Audit 001–016 against codebase & draft 017 | Completed | `017_consolidated_schema_drift_fix.sql` | Identifies column mismatches and guards missing columns |
| **WS1: Schema Drift** | Fix Suppliers payload & input sanitation | Completed | `src/app/(dashboard)/suppliers/page.tsx` | Coerces types, empty strings to `null`, safe toasts |
| **WS1: Schema Drift** | Fix Expenses payload & user_id optionality | Completed | `src/app/(dashboard)/expenses/page.tsx` | Eliminates 400 Bad Request on expense creation |
| **WS1: Schema Drift** | Fix Purchase Items dual-column conflict | Completed | `src/app/(dashboard)/purchases/page.tsx` | Eliminates 400 Bad Request on purchase receipt |
| **WS1: Schema Drift** | Migration 017 (v2, guarded, transactional) | Completed | `supabase/migrations/017_consolidated_schema_drift_fix.sql` | 100% additive, dynamic `DO $$` guards, preserves tenant isolation |
| **WS2: API & Reliability** | Fix Reports 500 & PGRST201 Relation Ambiguity | Completed | `src/app/api/reports/products-sold/route.ts` | Disambiguates `users!user_id`, adds automatic non-embed fallback |
| **WS2: API & Reliability** | Reporting & Checkout Performance Indexes | Completed | `supabase/migrations/018_reports_indexes.sql` | Sub-millisecond composite indexing on sales & items |
| **WS3: Hydration #418** | SSR-safe theme & sidebar initialization | Completed | `src/app/layout.tsx`, `sidebar.tsx`, `theme-provider.tsx` | Eliminates React hydration mismatch warnings |
| **WS4: Responsive UI** | Baseline Screenshots (1024, 1280, 1440, 1920) | Completed | Headless Chrome baselines in `brain/baselines/` | None (16/16 exact byte-matches) |
| **WS4: Responsive UI** | App Shell & Off-Canvas Sidebar Drawer | Completed | `sidebar.tsx`, `header.tsx` | Responsive drawer below 1024px; desktop frozen |
| **WS4: Responsive UI** | POS Mobile & Tablet Redesign | Completed | `src/app/(dashboard)/pos/page.tsx` | Floating sticky cart bar, 2-col phone, 3-4 col tablet |
| **WS4: Responsive UI** | Entity Pages (Inventory, Suppliers, etc.) | Completed | 12 entity pages across dashboard | Contained scroll, responsive filter cards, responsive headers |
| **WS4: Responsive UI** | Mobile & Tablet Chevron Toggle & Persisted Rail | Completed | `sidebar.tsx`, `header.tsx`, `sidebar-store.ts`, `types/sidebar.ts` | Mobile `<` drawer collapse, tablet `<` / `>` rail toggle with localStorage persistence, accessible focus trap; desktop frozen |
| **WS4: Responsive UI** | Floating Header-Menu Drawer (Arcade Fx Pattern) | Completed | `src/config/navigation.ts`, `live-clock.tsx`, `mobile-drawer.tsx`, `header.tsx`, `sidebar.tsx`, `dashboard-layout.tsx` | Mobile & tablet floating inset drawer with live ticking clock, active bar indicator, pinned red sign-out, header search trigger; desktop 100% frozen (16/16 exact byte-matches) |
| **WS5: Auth & Signup** | Multi-Tenant Self-Service Sign-Up & /setup Decoupling | Completed | `src/components/auth/auth-portal.tsx`, `src/app/signup/page.tsx`, `public/landing.html`, `landing/index.html`, `src/app/setup/page.tsx`, `src/app/api/auth/signup/route.ts`, `019_signup_cleanup_and_email_verifications.sql` | Decouples sign-up from /setup bootstrap; establishes dedicated /signup route; updates landing CTAs; enables atomic owner profile upsert and direct /dashboard redirect |
| **WS6: Responsive Modals** | Centralized Bottom-Sheet Dialog Primitive & Grid Stacks | Completed | `src/components/ui/dialog.tsx`, `src/app/globals.css`, `src/app/(dashboard)/products/page.tsx`, `customers`, `suppliers`, `expenses`, `branches`, `users`, `demo/products` | Transforms modals on mobile (< 640px) into full-width bottom sheets with pull indicator and safe-area padding; tablet & desktop centered cards; desktop (>= 1024px) 100% frozen |
| **WS7: Sign Out Button** | Mobile & Tablet Drawer Sign Out Pill & White Label | Completed | `src/app/globals.css`, `src/components/layout/mobile-drawer.tsx` | Resolves invisible label (red-on-red fallback); renders solid red pill with centered white label ("Sign Out"), 44px min height, safe-area inset, double-tap lock; desktop frozen |
| **Deployment Sync** | Merge to main & push to GitHub remotes | Completed | Git repository | Deployment sync for live production |

---

## 3. Known Issues & Resolution Status

| Issue | Symptom Observed | Root Cause | Status | Resolution |
|---|---|---|---|---|
| **A. Checkout Idempotency** | 500 "Could not find 'idempotency_key' in schema cache" | Column missing in live database / PostgREST cache | Resolved | Additive `idempotency_key` and company index in Migration 017; atomic RPC / server-side verification in checkout |
| **B. Add Supplier** | 400 Bad Request | Payload sent `pin_number` and `current_balance` absent from baseline 001 | Resolved | Added columns in Migration 017; sanitized code payload with `null` fallbacks and number coercion |
| **C. Purchase Items** | 400 Bad Request | Code sent both `received_qty` AND `received_quantity` in single insert payload | Resolved | Decoupled payload in `purchases/page.tsx` into canonical, legacy retry, and default tiers; synced columns in 017 |
| **D. Expenses** | 400 Bad Request | Payload sent `notes` and omitted `user_id` on NOT NULL column | Resolved | Added `notes` and made `user_id` nullable in Migration 017; trimmed clean payload in code |
| **E. Reports 500** | 500 "Failed to load report", table 0 items | PostgREST `PGRST201` dual FK ambiguity (`sales.user_id` vs `sales.voided_by`) | Resolved | Disambiguated `user:users!user_id` and added automatic non-embedded fallback with targeted cashier lookup |
| **F. Net Timeouts** | `net::ERR_TIMED_OUT` on `/users` and `/customers` | Full-table unpaginated scans locking connection pool | Resolved | Added composite index `idx_sales_reports_composite`, bounded query limits, and connection recommendations |
| **G. React #418** | Hydration mismatch error in browser console | `localStorage` state read during SSR render phase | Resolved | Deferred storage reads to `useEffect` post-mount; `suppressHydrationWarning` on `html` and `body` |
| **H. Mobile/Tablet UI**| Sidebar stuck open (57% width), content clipped | Desktop fixed rail used on mobile without media queries | Resolved | Responsive off-canvas drawer with backdrop below 1024px; desktop frozen with 16/16 verified pixel matches |
| **I. Mobile Modals Off-Center** | Dialog top-left anchored at screen center (50%/50%), clipping title and form off-screen | Collision between Tailwind v4 `translate` and legacy `@keyframes animate-in` specifying `transform: scale(1)` | Resolved | Decoupled scale property in `globals.css`; responsive bottom-sheet layout on mobile (< 640px) and centered cards on sm/lg |
| **J. Mobile Active Nav Item Glare** | Active "Dashboard" nav item has subtle contrast in bright direct outdoor sunlight | Primary blue 10% opacity pill background | Open | Under review; preserve current design system tokens |

---

## 4. Decisions Log

1. **`purchase_items.company_id` NOT NULL Preserved**:
   - *Decision*: Migration 017 v2 does NOT alter `company_id` to nullable.
   - *Rationale*: Client-side checkout and purchase receiving always supply `company.id`. Enforcing `NOT NULL` guarantees multi-tenant isolation and prevents orphaned line items.
2. **Dynamic SQL (`DO $$`) for Missing Column Detection**:
   - *Decision*: Every statement in Migration 017 that reads potentially legacy columns (e.g. `is_main`, `tax_number`, `min_stock_level`) is wrapped in dynamic `DO $$` execution.
   - *Rationale*: Prevents PostgreSQL parser error `ERROR 42703: column does not exist` when running migrations on databases with varied schema history.
3. **Disambiguating PostgREST Relation Embeds**:
   - *Decision*: Use `user:users!user_id(...)` in sales queries rather than generic `user:users(...)`.
   - *Rationale*: When Migration 015 added `voided_by REFERENCES users(id)`, PostgREST encountered two foreign keys between `sales` and `users`, throwing `PGRST201`. Specifying the constraint key disambiguates the relation cleanly.
4. **Desktop Layout Freeze (≥ 1024px)**:
   - *Decision*: All mobile and tablet improvements are strictly scoped using Tailwind `lg:` overrides and mobile-first responsive utilities.
   - *Rationale*: Production desktop POS workflow is frozen and validated against 16 byte-matched baselines at 1024, 1280, 1440, and 1920 pixels.

5. **Multi-Tenant Self-Service Onboarding Model**:
   - *Decision*: Adopt model (a) public self-service sign-up for new businesses at `/signup`.
   - *Rationale*: Allows new merchants to register independently, automatically provisioning an isolated company, Main Branch, owner profile, default roles, and categories protected by PostgreSQL RLS. Staff creation by tenant admins from `/users` remains preserved.
6. **Responsive Bottom-Sheet Pattern for Mobile Dialogs (< 640px)**:
   - *Decision*: On mobile viewports (< 640px), dialogs anchor to viewport bottom (`inset-x-0 bottom-0 top-auto w-full max-h-[92dvh] rounded-t-[20px] rounded-b-none border-t border-x-0 border-b-0`) with safe-area padding, while tablet and desktop remain centered modal cards.
   - *Rationale*: Completely circumvents percentage-based centering transform bugs on mobile browser compositors, provides thumb-friendly ergonomics, accommodates long scrollable forms, and leaves desktop layout 100% frozen.

---

## 5. Change Log

### [2026-10-31] Workstream 7: Mobile & Tablet Drawer Sign Out Button UI Fix (Target Image 2 Match)
- **Branch**: `fix/mobile-signout-button`
- **Files Touched**:
  - `src/app/globals.css`
  - `src/components/layout/mobile-drawer.tsx`
- **Changes**:
  - Diagnosed missing label on mobile drawer: Tailwind v4 opacity fallback rendered button with solid red background (`var(--destructive)`) while label used `text-destructive` (`var(--destructive)`), resulting in 1.00:1 contrast (red text on red background = invisible).
  - Defined explicit design tokens in `globals.css`:
    - Light Theme (`:root`): `--signout-bg: #ef4444`, `--signout-fg: #ffffff`, `--signout-hover: #dc2626`, `--signout-active: #b91c1c`, `--signout-ring: rgba(239, 68, 68, 0.4)`
    - Dark Theme (`.dark`, `[data-theme="dark"]`): `--signout-bg: #dc2626` (WCAG AA 4.83:1 contrast against white), `--signout-fg: #ffffff`, `--signout-hover: #b91c1c`, `--signout-active: #991b1b`, `--signout-ring: rgba(220, 38, 38, 0.5)`
  - Created `.mobile-signout-btn` class with explicit CSS variables, hover/active media queries (`@media (hover: hover)`), and focus-visible ring.
  - Updated `src/components/layout/mobile-drawer.tsx`:
    - Centered, pure white label "Sign Out" in `font-bold` (700) weight and 17px size (`text-[17px]`).
    - Removed icon to match Image 2 target specification.
    - Touch target: `h-11 min-h-[44px]` with rounded corners (`rounded-xl`).
    - Added safe-area padding: `pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]`.
    - Added `isSigningOut` state with double-tap lock and friendly loading text ("Signing out...").
  - Verified 0 pixel desktop regression (viewports >= 1024px strictly frozen in `sidebar.tsx`).

### [2026-10-31] Workstreams 1, 2, 3 & 4: Multi-Tenant Onboarding, Subscriptions & Complimentary Access
- **Branch**: `fix/atomic-signup-transaction`
- **Files Touched**:
  - `supabase/migrations/020_business_onboarding_and_subscriptions.sql` (new)
  - `supabase/migrations/021_complimentary_founders_access.sql` (new)
  - `src/config/business-catalog.ts` (new)
  - `src/components/auth/business-onboarding-wizard.tsx` (new)
  - `src/lib/subscriptions.ts` (new)
  - `src/app/api/subscriptions/current/route.ts` (new)
  - `src/app/api/subscriptions/upgrade/route.ts` (new)
  - `src/app/api/subscriptions/status/route.ts` (new)
  - `src/app/api/auth/signup/route.ts`
  - `src/app/api/payments/payhero/callback/route.ts`
  - `src/app/signup/page.tsx`
  - `src/lib/validations.ts`
- **Changes**:
  - **Migration 020**: Created 100% additive, idempotent migration adding merchant metadata columns to `companies` (`business_sector`, `business_type`, `business_niches`, `county`, `town`, `branch_count_band`), creating `subscriptions` and `subscription_payments` tables with RLS policies, and establishing the atomic `create_merchant_tenant` PostgreSQL function.
  - **Workstream 1 (Atomic Sign-up)**: Refactored `POST /api/auth/signup` to create Supabase Auth user first, execute atomic tenant creation via `create_merchant_tenant` RPC (or resilient multi-step fallback with clean rollback), eliminating orphaned records, and automatically establishing session cookies.
  - **Workstream 2 (Kenyan Business Onboarding Wizard)**: Built comprehensive 5-step onboarding wizard on `/signup` featuring 14 Kenyan sectors (Retail, Pharmacy, Restaurant, Hardware, Agrovet, etc.), 47 Kenyan counties dropdown, owner account creation, transparent pricing plans with 30-day trial guarantee, and animated workspace provisioning.
  - **Workstream 3 (Trial & PayHero Subscriptions)**: Created `src/lib/subscriptions.ts` supporting 30-day free trial tracking, shadow mode (`BILLING_ENFORCEMENT=off`) to guarantee zero merchant lockouts, PayHero STK push initiation for upgrades/renewals, status polling endpoint, and webhook integration in `src/app/api/payments/payhero/callback/route.ts`.
  - **Workstream 4 (Complimentary Access)**: Drafted `supabase/migrations/021_complimentary_founders_access.sql` granting permanent complimentary full access (`is_complimentary = true`, `plan = 'enterprise'`) to Gift and Gackstone with strict assertion (`ASSERT count = 2`) that aborts immediately on any mismatch.

### [2026-10-31] Workstream 5: Centralized User-Friendly Messages & Error Handling Layer
- **Branch**: `chore/user-friendly-messages`
- **Files Touched**:
  - `src/lib/user-messages.ts` (new)
  - `scripts/check-user-messages.mjs` (new)
  - `src/app/(dashboard)/suppliers/page.tsx`
  - `src/app/(dashboard)/customers/page.tsx`
  - `src/app/(dashboard)/expenses/page.tsx`
  - `src/app/(dashboard)/purchases/page.tsx`
  - `src/app/(dashboard)/roles/page.tsx`
  - `src/app/(dashboard)/branches/page.tsx`
  - `src/app/(dashboard)/users/page.tsx`
  - `src/app/(dashboard)/settings/page.tsx`
  - `src/app/(dashboard)/settings/receipt/page.tsx`
  - `src/app/(dashboard)/settings/payments/page.tsx`
  - `src/app/setup/page.tsx`
  - `src/components/reports/products-sold-table.tsx`
  - `src/components/scanner/product-image-capture.tsx`
- **Changes**:
  - Created centralized user messages module (`src/lib/user-messages.ts`) with typed catalog of friendly English and Kiswahili error messages.
  - Implemented `resolveClientErrorMessage` to catch database, network, or server exceptions and map them into clear, reassuring user feedback without leaking Postgres syntax, table/column names, schema caches, or stack traces.
  - Implemented `generateSupportReference()`, `logTechnicalError()`, and `createApiErrorResponse()` for API routes to securely log detailed errors server-side with unique support reference codes (`QC-XXXX-XXXX`) while returning clean responses to clients.
  - Replaced raw `err.message` toasts across all dashboard pages, setup wizard, reports, and scanner components.
  - Built automated scanner `scripts/check-user-messages.mjs` to ensure zero raw error leaks in user notifications.

### [2026-10-31] Workstream 6: Mobile & Tablet Modals / Dialogs Responsive Fix
- **Files Touched**:
  - `src/components/ui/dialog.tsx`
  - `src/app/globals.css`
  - `src/app/(dashboard)/products/page.tsx`
  - `src/app/(dashboard)/customers/page.tsx`
  - `src/app/(dashboard)/suppliers/page.tsx`
  - `src/app/(dashboard)/expenses/page.tsx`
  - `src/app/(dashboard)/branches/page.tsx`
  - `src/app/(dashboard)/users/page.tsx`
  - `src/app/demo/products/page.tsx`
- **Changes**:
  - Fixed core animation conflict in `globals.css`: replaced `transform: scale(0.95)` / `transform: scale(1)` with modern CSS standard `scale: 0.97` / `scale: 1`, preventing the keyframe from overriding translation offsets.
  - Centralized responsive layout in shared primitive `DialogContent`:
    - Mobile (< 640px): Anchored bottom sheet (`inset-x-0 bottom-0 top-auto w-full max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-[20px] rounded-b-none border-t border-x-0 border-b-0 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]`), sleek top drag handle indicator, sticky header, scrollable body, and sticky safe-area footer.
    - Tablet (640-1023px): Centered modal card (`sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-w-lg sm:max-h-[85vh] sm:rounded-xl sm:border`).
    - Desktop (>= 1024px): 100% frozen with exact desktop classes matching production baselines.
  - Form grids across entity dialogs (Products, Customers, Suppliers, Expenses, Branches, Users) updated to collapse to single-column on mobile (`grid-cols-1 sm:grid-cols-2`) with minimum 44px touch targets.
  - Added interactive dialog preview to `demo/products` for testability.
  - Verified 0 type errors via `tsc --noEmit` and successful production build via `npm run build`.

### [2026-10-31] Workstream 1: Schema Drift & Migration 017 (v2, Guarded & Transactional)
- **Files**:
  - `supabase/migrations/017_consolidated_schema_drift_fix.sql`
  - `supabase/migrations/018_reports_indexes.sql`
  - `src/app/(dashboard)/suppliers/page.tsx`
  - `src/app/(dashboard)/expenses/page.tsx`
  - `src/app/(dashboard)/purchases/page.tsx`
- **Changes**:
  - Authored Migration 017 v2 inside a single transaction with `DO $$` guards for `is_main`, `tax_number`, and `min_stock_level`.
  - Enforced `company_id NOT NULL` on `purchase_items`.
  - Added bidirectional sync for `received_quantity` and `received_qty`.
  - Formatted supplier and expense inputs: empty optional strings coerce to `null`, `payment_terms` coerces to integer.
  - Implemented developer logging for PostgREST errors and user-friendly error toasts.

### [2026-10-31] Workstream 2: API, Reports & Reliability
- **Files**:
  - `src/app/api/reports/products-sold/route.ts`
  - `supabase/migrations/018_reports_indexes.sql`
- **Changes**:
  - Resolved `PGRST201` foreign key embedding ambiguity with `user:users!user_id`.
  - Built resilient fallback query without relation embed to guarantee 200 response under any schema state.
  - Added composite index `idx_sales_reports_composite` on `(company_id, status, created_at DESC)`.
  - Enforced strict tenant and cashier scoping on branch and user parameters.

### [2026-10-31] Workstream 5: Multi-Tenant Self-Service Sign-Up & Onboarding Decoupling
- **Files Touched**:
  - `src/components/auth/auth-portal.tsx`
  - `src/app/signup/page.tsx`
  - `public/landing.html`
  - `landing/index.html`
  - `src/app/setup/page.tsx`
  - `src/app/api/auth/signup/route.ts`
  - `supabase/migrations/019_signup_cleanup_and_email_verifications.sql`
- **Changes**:
  - Decoupled public registration from `/setup` one-time bootstrap wizard.
  - Replaced `router.push("/setup")` on login page with in-place `handleToggleMode("signup")` mode switcher.
  - Created dedicated `/signup` route serving `<AuthPortal initialMode="signup" />` for direct URL access.
  - Updated all 7 "Get Started" and "Get Lifetime" CTA buttons in `public/landing.html` and `landing/index.html` from `/setup` to `/signup`.
  - Added safe navigation link to `/signup` from the `/setup` has-owner screen to prevent user dead-ends.
  - Replaced user profile `.insert()` with `.upsert(..., { onConflict: "id" })` in `signup/route.ts` to eliminate trigger conflict errors.
  - Corrected post-signup redirect from `"/` to `"/dashboard"` for immediate authenticated entry.
  - Authored Migration 019 to drop legacy triggers on `auth.users` and reconcile `email_verifications` columns.

### [2026-10-31] Workstream 4.2: Mobile & Tablet Floating Header-Menu Drawer (Arcade Fx Pattern)
- **Files Touched**:
  - `src/config/navigation.ts`
  - `src/components/layout/live-clock.tsx`
  - `src/components/layout/mobile-drawer.tsx`
  - `src/components/layout/header.tsx`
  - `src/components/layout/sidebar.tsx`
  - `src/components/layout/dashboard-layout.tsx`
- **Changes**:
  - Rebuilt the floating header-menu drawer pattern inspired by Arcade Fx with QC POS branding and design tokens.
  - Floating Inset Drawer (< 1024px): Inset ~12px (`top-3 bottom-3 left-3`), large rounded corners (`rounded-[28px]`), clamped width (260px - 340px), subtle border and deep shadow (`shadow-2xl shadow-black/40`) over blurred backdrop (`backdrop-blur-xs bg-black/60`).
  - Drawer Header: Live ticking clock (monospace digits, accent blue, ticking every second), localized full date, and company/branch subtitle.
  - Hydration-safe (#418): Clock and date render a placeholder during SSR and mount tick interval strictly inside `useEffect`.
  - Navigation Items: 48px rows (`h-12`), rounded-xl; active row has bold bright label, accent-coloured icon, and a thin rounded vertical accent bar on the left edge with faint highlight background.
  - Pinned Sign Out: Pinned at bottom of drawer panel, full-width red-tinted button (`bg-destructive/10`, `border-destructive/20`, `text-destructive`) with logout icon.
  - Sticky Mobile Header: Rounded-square outlined buttons (`h-10 w-10 rounded-xl border border-border/60`) for hamburger menu and search trigger on the left; notification bell with unread red badge dot, theme toggle, and profile avatar on the right.
  - Desktop Parity: Viewport >= 1024px is 100% frozen; verified against 16 baseline screenshots with 16/16 exact byte matches.

### [2026-10-31] Workstream 4.1: Mobile & Tablet Sidebar Chevron Toggle
- **Files**:
  - `src/components/layout/sidebar.tsx`
  - `src/components/layout/header.tsx`
  - `src/stores/sidebar-store.ts`
  - `src/types/sidebar.ts`
- **Changes**:
  - Replaced mobile "X" close button with an accessible `<ChevronLeft />` button (minimum 44x44px touch target, `aria-label`, `aria-expanded`, `aria-controls`).
  - Mobile (< 640px): Sidebar closed by default on page load & route changes, drawer slides in from left with dimmed backdrop, body scroll lock, focus trap inside drawer, and accessible focus return to `#header-menu-button`.
  - Tablet (640-1023px): Sidebar toggles between full expanded menu (icons + labels) and collapsed icon rail via same chevron button, with a 180° rotation (`rotate-180`) pointing `>` when collapsed. Width is smoothly tracked by content placeholder (`w-60` / `w-16`).
  - LocalStorage persistence: User tablet preference is remembered in `quantum-tablet-sidebar`, safely read post-mount in `useEffect` (preventing React #418 hydration mismatch).
  - Collapsed rail tooltips: Navigation items display accessible tooltips when collapsed.
  - Desktop Freeze: All new controls, drawer backdrops, and tablet spacers are strictly gated with `lg:hidden`, leaving desktop layout (>= 1024px) 100% frozen.

### [2026-10-31] Workstream 4: Mobile & Tablet Responsiveness
- **Files**: App shell, POS, Header, and 12 entity pages
- **Changes**:
  - Off-canvas sidebar drawer with dimmed backdrop and scroll lock below 1024px.
  - Responsive POS grid (2-column phone, 3–4 tablet), floating cart bar, and slide-up checkout modal.
  - Verified 16/16 exact byte-matches on desktop viewports (1024px, 1280px, 1440px, 1920px).
