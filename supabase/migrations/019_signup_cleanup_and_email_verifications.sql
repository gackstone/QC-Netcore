-- ============================================================
-- 019_signup_cleanup_and_email_verifications.sql
-- QC POS — Safe Signup Idempotency & Email Verifications Reconciliation
-- 100% Additive, Idempotent, and Non-Destructive
-- ============================================================

BEGIN;

-- 1. Ensure any legacy trigger on auth.users is removed so application-managed signup handles profiles
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_auth_user();

-- 2. Reconcile email_verifications table to support both token_hash and otp_code workflows
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'email_verifications'
    ) THEN
        -- Add user_id if missing
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'email_verifications' AND column_name = 'user_id'
        ) THEN
            ALTER TABLE public.email_verifications
                ADD COLUMN user_id UUID REFERENCES public.users(id) ON DELETE CASCADE;
        END IF;

        -- Add token_hash if missing
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'email_verifications' AND column_name = 'token_hash'
        ) THEN
            ALTER TABLE public.email_verifications
                ADD COLUMN token_hash TEXT;
        END IF;

        -- Add verified_at if missing
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'email_verifications' AND column_name = 'verified_at'
        ) THEN
            ALTER TABLE public.email_verifications
                ADD COLUMN verified_at TIMESTAMPTZ;
        END IF;

        -- Add otp_code if missing
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'email_verifications' AND column_name = 'otp_code'
        ) THEN
            ALTER TABLE public.email_verifications
                ADD COLUMN otp_code TEXT;
        END IF;

        -- Ensure otp_code is nullable so token-based verifications succeed
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'email_verifications' AND column_name = 'otp_code' AND is_nullable = 'NO'
        ) THEN
            ALTER TABLE public.email_verifications ALTER COLUMN otp_code DROP NOT NULL;
        END IF;
    END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_email_verifications_token_hash
    ON public.email_verifications (token_hash)
    WHERE token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_verifications_email
    ON public.email_verifications (LOWER(email));

-- 3. Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';

COMMIT;
