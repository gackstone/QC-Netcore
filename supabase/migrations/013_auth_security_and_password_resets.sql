-- ============================================================
-- 013_auth_security_and_password_resets.sql
-- QC POS — Authentication Security, Lockouts & Password Resets
-- ============================================================

-- 1. Create user_status enum if not exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_status') THEN
        CREATE TYPE user_status AS ENUM ('active', 'pending', 'disabled');
    END IF;
END$$;

-- 2. Enhance users table with all required auth & security columns
-- Existing columns: id, company_id, branch_id, email, full_name, phone, role, is_active, avatar_url, created_at, updated_at, deleted_at
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS username               TEXT,
    ADD COLUMN IF NOT EXISTS password_hash          TEXT,
    ADD COLUMN IF NOT EXISTS status                 user_status NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS email_verified_at      TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_login_at          TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS failed_attempts        INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS locked_until           TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS must_change_password   BOOLEAN NOT NULL DEFAULT FALSE;

-- Add generated/compatible alias columns (merchant_id -> company_id, name -> full_name)
-- so queries using either (merchant_id, name) or (company_id, full_name) work seamlessly
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'merchant_id'
    ) THEN
        ALTER TABLE public.users
            ADD COLUMN merchant_id UUID GENERATED ALWAYS AS (company_id) STORED;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'name'
    ) THEN
        ALTER TABLE public.users
            ADD COLUMN name TEXT GENERATED ALWAYS AS (full_name) STORED;
    END IF;
END$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username
    ON public.users (LOWER(username))
    WHERE username IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_merchant_id
    ON public.users (merchant_id);

CREATE INDEX IF NOT EXISTS idx_users_status
    ON public.users (status);

-- Keep is_active and status synchronized
CREATE OR REPLACE FUNCTION public.sync_user_status_is_active()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.is_active = FALSE AND NEW.status = 'active' THEN
            NEW.status := 'disabled';
        ELSIF NEW.status != 'active' THEN
            NEW.is_active := FALSE;
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            NEW.is_active := (NEW.status = 'active');
        ELSIF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
            NEW.status := CASE WHEN NEW.is_active THEN 'active'::user_status ELSE 'disabled'::user_status END;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_user_status_is_active ON public.users;
CREATE TRIGGER trg_sync_user_status_is_active
    BEFORE INSERT OR UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.sync_user_status_is_active();

-- 3. Create password_resets table for time-limited, single-use reset tokens
CREATE TABLE IF NOT EXISTS public.password_resets (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email       TEXT NOT NULL,
    token_hash  TEXT NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_resets_email ON public.password_resets (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_password_resets_token_hash ON public.password_resets (token_hash);
CREATE INDEX IF NOT EXISTS idx_password_resets_expires_at ON public.password_resets (expires_at);

ALTER TABLE public.password_resets ENABLE ROW LEVEL SECURITY;

-- Only service_role (server API routes) can access password_resets

-- 4. Create email_verifications table for signed verification links
CREATE TABLE IF NOT EXISTS public.email_verifications (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    email       TEXT NOT NULL,
    token_hash  TEXT NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_verifications_token_hash ON public.email_verifications (token_hash);
ALTER TABLE public.email_verifications ENABLE ROW LEVEL SECURITY;

-- 5. Update RLS helper functions to also enforce user status = 'active'
CREATE OR REPLACE FUNCTION get_user_company_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT company_id FROM public.users
    WHERE id = auth.uid()
      AND status = 'active'
      AND is_active = TRUE
      AND deleted_at IS NULL
    LIMIT 1;
$$;
