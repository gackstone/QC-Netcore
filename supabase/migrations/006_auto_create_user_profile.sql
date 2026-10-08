-- ============================================================
-- 006_auto_create_user_profile.sql
-- Auto-create app user when Supabase Auth user is created
-- First user per company becomes owner automatically
-- ============================================================

-- Remove placeholder seed user (if it exists, since it has no matching auth user)
DELETE FROM public.users WHERE id = 'c0000000-0000-0000-0000-000000000001';

-- Trigger function: auto-create app user on auth signup
-- First user for the company becomes owner, rest become cashiers
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_company_id UUID := 'a0000000-0000-0000-0000-000000000001';
    v_role TEXT;
    v_has_owner BOOLEAN;
BEGIN
    -- Check if this company already has an owner
    SELECT EXISTS(
        SELECT 1 FROM public.users
        WHERE company_id = v_company_id
          AND role = 'owner'
          AND deleted_at IS NULL
    ) INTO v_has_owner;

    -- First user becomes owner, rest become cashiers
    IF v_has_owner THEN
        v_role := 'cashier';
    ELSE
        v_role := 'owner';
    END IF;

    INSERT INTO public.users (id, company_id, email, full_name, role, is_active)
    VALUES (
        NEW.id,
        v_company_id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
        v_role::public.user_role,
        TRUE
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Don't block auth user creation if profile insert fails
        RAISE WARNING 'Failed to create user profile: %', SQLERRM;
        RETURN NEW;
END;
$$;

-- Create trigger (drop first if exists to allow re-running)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
