# Quantum POS — VPS Deployment & Security Hardening Guide

## Overview

This is the full Quantum POS application with Supabase backend. This guide covers deployment to a VPS and the security hardening that must be implemented.

---

## 1. VPS Setup

### Requirements

- Node.js 18+ (recommended: 20 LTS)
- npm or pnpm
- A Supabase project (free tier works)
- A domain name (for HTTPS)
- Nginx or Caddy as reverse proxy

### Install & Run

```bash
cd pos-vps
npm install
cp .env.example .env.local
# Fill in your Supabase credentials in .env.local
npm run build
npm start
```

### Environment Variables (.env.local)

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_IMAGE_STORAGE_PROVIDER=supabase
```

**CRITICAL:** The `SUPABASE_SERVICE_ROLE_KEY` must NEVER be exposed to the browser. It is only used in API routes (`src/app/api/`).

### Nginx Reverse Proxy (example)

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    # Security headers
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## 2. Database Setup

Run these SQL migrations **in order** in the Supabase SQL Editor:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_functions_and_triggers.sql`
4. `supabase/migrations/004_seed_data.sql` (optional — creates demo company/categories)
5. `supabase/migrations/005_product_image_storage.sql`
6. `supabase/migrations/006_cleanup_user_trigger.sql`
7. `supabase/migrations/007_add_track_stock.sql`

After migrations, go to `https://yourdomain.com/setup` to create the first admin account.

---

## 3. Security Architecture (Current State)

### What is already secure

| Feature | Status | How |
|---------|--------|-----|
| Auth provider | Supabase Auth | Industry-standard, handles password hashing, JWT tokens |
| Session management | Supabase SSR cookies | HttpOnly, Secure, SameSite cookies via `@supabase/ssr` |
| Password storage | Supabase managed | Never stored in app code or database |
| RLS on all tables | Implemented | Every table has Row Level Security policies |
| Business isolation | RLS policies | Users can only access their own company's data |
| Role-based access | RLS + helper functions | `is_owner_or_admin()`, `is_manager_or_above()` check roles at DB level |
| API routes use service role | Server-only | `SUPABASE_SERVICE_ROLE_KEY` never reaches browser |
| Middleware session refresh | `src/lib/supabase/middleware.ts` | Refreshes session on every request |

### What needs hardening

The items below are the security improvements that should be implemented. Each includes the specific file(s) to modify and what to do.

---

## 4. Security Hardening Tasks

### 4.1 Login Rate Limiting

**Problem:** No rate limiting on login attempts. Brute-force attacks possible.

**File:** `src/app/(auth)/login/page.tsx`

**Solution:** Add server-side rate limiting. Options:

- **Supabase built-in:** Supabase Auth has built-in rate limiting (5 attempts per email per 5 minutes). Verify this is enabled in your Supabase project under Authentication → Rate Limits.
- **Application-level:** Add a simple in-memory rate limiter or use Upstash Redis for distributed rate limiting.

**Implementation approach:**
```
Create: src/lib/rate-limit.ts
```

Use a simple in-memory counter keyed by IP + email. On the login API route, check the counter before calling Supabase Auth. Return `429 Too Many Requests` with a generic message.

**Generic error message for all auth failures:**
```
"Invalid email or password."
```

Never reveal whether the email exists or the password was wrong.

### 4.2 Password Strength Enforcement

**Problem:** No password strength requirements on signup or password change.

**Files:**
- `src/app/setup/page.tsx` — first admin signup
- `src/app/(auth)/login/page.tsx` — if adding registration
- `src/lib/validations.ts` — add password schema

**Solution:**
```
Add to src/lib/validations.ts:

export const passwordSchema = z.string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must be less than 128 characters")
```

Add a password strength indicator component:
```
Create: src/components/ui/password-strength.tsx
```

Weak (< 8 chars), Fair (8-11), Good (12-15), Strong (16+). Use existing Quantum POS colors.

### 4.3 Forgot Password Flow

**Problem:** No password reset functionality.

**Files:**
- `src/app/(auth)/login/page.tsx` — add "Forgot Password?" link
- `src/app/(auth)/reset-password/page.tsx` — create new page

**Solution:**

Create a reset password page that calls:
```typescript
await supabase.auth.resetPasswordForEmail(email, {
  redirectTo: 'https://yourdomain.com/reset-password'
})
```

Supabase handles the email and token generation. Never create custom reset tokens.

**Generic message:**
```
"If an account exists for this email, you'll receive reset instructions."
```

### 4.4 Session Expiration & Refresh

**Problem:** No explicit session expiration handling.

**File:** `src/lib/supabase/middleware.ts`

**Current state:** The middleware refreshes the session on every request, which is good. But there's no maximum session lifetime.

**Solution:** Supabase Auth sessions have a default expiration (1 hour access token, 7 days refresh token). Configure this in Supabase dashboard under Authentication → Settings.

For additional security, add session invalidation on password change:
```typescript
// After password change, call:
await supabase.auth.signOut()
// Then redirect to login
```

### 4.5 Logout Invalidation

**Problem:** Current logout may not fully invalidate the session.

**File:** `src/stores/auth-store.ts`

**Current code:**
```typescript
signOut: async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    set({ user: null, company: null, branch: null, branches: [] })
}
```

**This is correct.** `supabase.auth.signOut()` invalidates the session server-side and clears cookies. Verify this works by checking that after logout, navigating to `/pos` redirects to `/login`.

### 4.6 Client-Side Role Checks (UI Only)

**Problem:** Some pages check roles client-side for UI display but don't enforce on backend.

**Files to audit:**
- `src/components/layout/sidebar.tsx` — hides menu items based on role
- `src/app/(dashboard)/users/page.tsx` — shows admin features
- `src/app/(dashboard)/roles/page.tsx` — shows role management

**Current state:** The sidebar hides items for non-admin roles, but RLS policies enforce access at the database level. This is the correct pattern.

**Verification:** Try accessing `/users` directly as a cashier. RLS should prevent data access even if the page loads.

### 4.7 Business/Shop Isolation

**Problem:** Need to verify that changing `company_id` in requests doesn't expose other businesses' data.

**Current state:** RLS policies use `get_user_company_id()` which reads from the `users` table:
```sql
CREATE OR REPLACE FUNCTION get_user_company_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
    SELECT company_id FROM users WHERE id = auth.uid() AND deleted_at IS NULL LIMIT 1;
$$;
```

This means `company_id` is derived from the authenticated user, NOT from client input. This is secure.

**Verification:** In the browser console, try:
```javascript
const supabase = createClient()
const { data } = await supabase.from("products").select("*").eq("company_id", "other-company-uuid")
// Should return empty or error — RLS blocks it
```

### 4.8 API Route Authorization

**Problem:** API routes should verify the caller's role.

**Files:**
- `src/app/api/setup/route.ts` — creates first admin
- `src/app/api/users/route.ts` — creates users

**Current state:** These routes use `SUPABASE_SERVICE_ROLE_KEY` which bypasses RLS. They should verify the caller is an authenticated owner/admin before performing privileged operations.

**Solution:** In each API route, verify the caller:
```typescript
const supabase = createServerClient(...)
const { data: { user } } = await supabase.auth.getUser()
if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

const { data: profile } = await supabase
  .from("users")
  .select("role")
  .eq("id", user.id)
  .single()

if (!["owner", "admin"].includes(profile?.role)) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 })
}
```

### 4.9 Console.log Cleanup

**Problem:** Some `console.error` and `console.warn` calls may leak sensitive info in production.

**Files to audit:**
- `src/stores/auth-store.ts` — logs errors
- `src/app/(dashboard)/products/page.tsx` — logs errors
- Various other pages

**Solution:** Replace `console.error` with a production-safe logger that doesn't output in production:
```typescript
const logger = {
  error: process.env.NODE_ENV === 'development' ? console.error : () => {},
  warn: process.env.NODE_ENV === 'development' ? console.warn : () => {},
}
```

### 4.10 Security Headers

**Already covered by Nginx config above.** Additionally, add to `next.config.ts`:

```typescript
const nextConfig = {
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-XSS-Protection', value: '1; mode=block' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    }]
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co', pathname: '/storage/v1/object/public/**' },
    ],
  },
}
```

---

## 5. Security Checklist

Before going live, verify:

- [ ] Supabase RLS enabled on ALL tables
- [ ] `get_user_company_id()` derives company from auth user, not client input
- [ ] `is_owner_or_admin()` and `is_manager_or_above()` functions exist
- [ ] Login shows generic "Invalid email or password" for all failures
- [ ] Rate limiting active on login (Supabase dashboard or custom)
- [ ] Password minimum 12 characters enforced
- [ ] Forgot password flow works
- [ ] Logout invalidates session server-side
- [ ] `/setup` only works when no owner exists
- [ ] API routes verify caller authentication and role
- [ ] `SUPABASE_SERVICE_ROLE_KEY` never reaches browser
- [ ] HTTPS enforced (Nginx redirect)
- [ ] Security headers configured
- [ ] No `console.log` of sensitive data in production
- [ ] Old images deleted from storage when replaced
- [ ] Deleted products have images cleaned up from storage

---

## 6. Supabase Dashboard Settings

Configure these in your Supabase project:

### Authentication → Settings
- **Site URL:** `https://yourdomain.com`
- **Redirect URLs:** `https://yourdomain.com`, `https://yourdomain.com/reset-password`
- **JWT Expiry:** 3600 (1 hour)
- **Refresh Token Rotation:** Enabled
- **Reuse Interval:** 10 seconds

### Authentication → Rate Limits
- **Sign in:** 5 attempts per 5 seconds per email
- **Sign up:** 10 per hour per IP
- **Password reset:** 3 per hour per email

### Storage
- **Max file size:** 5 MB
- **Allowed MIME types:** `image/jpeg`, `image/png`, `image/webp`

---

## 7. First-Time Setup Flow

1. Deploy to VPS
2. Run SQL migrations in Supabase SQL Editor
3. Navigate to `https://yourdomain.com/setup`
4. Create business name, admin email, admin password
5. Admin account is created with `owner` role
6. Log in at `https://yourdomain.com/login`
7. Add employees via Users page (creates both auth + profile)

---

## 8. File Structure (Security-Relevant)

```
src/
├── app/
│   ├── (auth)/login/page.tsx          # Login UI
│   ├── api/setup/route.ts             # First admin creation (service role)
│   ├── api/users/route.ts             # User creation (service role)
│   └── setup/page.tsx                 # Setup wizard
├── hooks/
│   └── use-auth.ts                    # Auth state hook
├── lib/
│   ├── supabase/
│   │   ├── client.ts                  # Browser client (anon key only)
│   │   ├── server.ts                  # Server client (cookies)
│   │   └── middleware.ts              # Session refresh
│   ├── validations.ts                 # Zod schemas
│   └── utils.ts                       # Utilities
├── middleware.ts                       # Route protection
├── stores/
│   └── auth-store.ts                  # Auth state management
supabase/migrations/
├── 001_initial_schema.sql             # Tables + indexes
├── 002_rls_policies.sql               # RLS policies (SECURITY CRITICAL)
├── 003_functions_and_triggers.sql     # Helper functions
├── 005_product_image_storage.sql      # Storage bucket + policies
├── 006_cleanup_user_trigger.sql       # Trigger cleanup
└── 007_add_track_stock.sql            # Track stock column
```

---

## 9. Quick Security Audit Commands

Check for localStorage token storage:
```bash
grep -r "localStorage" src/ --include="*.ts" --include="*.tsx"
```

Check for hardcoded credentials:
```bash
grep -r "password" src/ --include="*.ts" --include="*.tsx" -i
```

Check for console.log in production:
```bash
grep -r "console.log" src/ --include="*.ts" --include="*.tsx"
```

Check RLS is enabled:
```sql
SELECT tablename, rowsecurity FROM pg_tables 
WHERE schemaname = 'public' AND rowsecurity = false;
```
Should return empty — all tables must have RLS.
