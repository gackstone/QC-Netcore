-- ============================================================
-- 006_cleanup_user_trigger.sql
-- Remove old trigger approach — app handles profile creation
-- ============================================================

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_auth_user();
