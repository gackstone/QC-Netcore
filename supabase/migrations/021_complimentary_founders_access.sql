-- ============================================================
-- 021_complimentary_founders_access.sql
-- QC POS — Permanent Complimentary Full Access for Founders (Gift & Gackstone)
-- Safe, Transactional, Strict Assertion (Aborts on any mismatch)
-- ============================================================

BEGIN;

DO $$
DECLARE
    -- REPLACE THESE PLACEHOLDERS WITH EXACT CONFIRMED EMAILS FROM AUDIT QUERY G
    c_gift_email CONSTANT TEXT := 'GIFT_EMAIL_PLACEHOLDER';
    c_gackstone_email CONSTANT TEXT := 'GACKSTONE_EMAIL_PLACEHOLDER';
    
    v_matched_count INTEGER := 0;
    v_record RECORD;
BEGIN
    -- 1. Count matched admin/owner accounts
    SELECT COUNT(DISTINCT u.company_id) INTO v_matched_count
    FROM public.users u
    WHERE LOWER(u.email) IN (LOWER(c_gift_email), LOWER(c_gackstone_email))
      AND u.deleted_at IS NULL;

    -- Strict Assertion: If the count of matched companies is not exactly 2, ABORT IMMEDIATELY.
    -- This prevents accidental wildcards, typos, or partial executions.
    IF v_matched_count <> 2 THEN
        RAISE EXCEPTION 'COMPLIMENTARY_GRANT_ABORTED: Expected exactly 2 distinct founder company accounts, but found %. Please verify emails.', v_matched_count;
    END IF;

    -- 2. Grant permanent complimentary full access in subscriptions table
    FOR v_record IN
        SELECT DISTINCT u.company_id, u.email
        FROM public.users u
        WHERE LOWER(u.email) IN (LOWER(c_gift_email), LOWER(c_gackstone_email))
          AND u.deleted_at IS NULL
    LOOP
        INSERT INTO public.subscriptions (
            company_id,
            plan,
            billing_interval,
            status,
            trial_starts_at,
            trial_ends_at,
            current_period_starts_at,
            current_period_ends_at,
            is_complimentary,
            complimentary_reason
        ) VALUES (
            v_record.company_id,
            'enterprise',
            'annual',
            'active',
            NOW(),
            NOW() + INTERVAL '100 years',
            NOW(),
            NOW() + INTERVAL '100 years',
            TRUE,
            'Permanent complimentary founder access granted to ' || v_record.email
        )
        ON CONFLICT (company_id) DO UPDATE SET
            plan = 'enterprise',
            status = 'active',
            is_complimentary = TRUE,
            complimentary_reason = 'Permanent complimentary founder access granted to ' || v_record.email,
            trial_ends_at = NOW() + INTERVAL '100 years',
            current_period_ends_at = NOW() + INTERVAL '100 years',
            updated_at = NOW();

        -- Also ensure the company has feature flags enabled for all modules
        UPDATE public.companies
        SET feature_flags = jsonb_build_object(
            'all_modules_enabled', true,
            'unlimited_branches', true,
            'unlimited_users', true,
            'bypass_billing_prompts', true
        )
        WHERE id = v_record.company_id;
    END LOOP;

    RAISE NOTICE 'SUCCESS: Granted permanent complimentary full access to 2 founder companies.';
END$$;

COMMIT;
