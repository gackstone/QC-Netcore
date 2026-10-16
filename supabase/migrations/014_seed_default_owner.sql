-- ============================================================
-- 014_seed_default_owner.sql
-- QC POS — Seed Default Owner Account (Force Password Change on First Login)
-- ============================================================

DO $$
DECLARE
    v_company_id UUID := 'a0000000-0000-0000-0000-000000000001';
    v_branch_id  UUID := 'b0000000-0000-0000-0000-000000000001';
    v_user_id    UUID := 'c0000000-0000-0000-0000-000000000001';
    v_email      TEXT := 'owner@pos.quantumcode.co.ke';
    v_password   TEXT := 'ChangeMe@123!';
    v_hash       TEXT;
BEGIN
    -- 1. Ensure default merchant store (company) exists
    INSERT INTO public.companies (id, name, phone, email, address, city, country, currency, settings)
    VALUES (
        v_company_id,
        'QC POS Default Store',
        '+254 700 000 000',
        'owner@pos.quantumcode.co.ke',
        'Moi Avenue',
        'Nairobi',
        'Kenya',
        'KES',
        '{"tax_rate": 16.00, "tax_inclusive": false, "low_stock_threshold": 10}'::JSONB
    )
    ON CONFLICT (id) DO NOTHING;

    -- 2. Ensure default branch exists
    INSERT INTO public.branches (id, company_id, name, phone, email, address, city, is_active)
    VALUES (
        v_branch_id,
        v_company_id,
        'Main Branch',
        '+254 700 000 000',
        'owner@pos.quantumcode.co.ke',
        'Moi Avenue, Nairobi',
        'Nairobi',
        TRUE
    )
    ON CONFLICT (id) DO NOTHING;

    -- 3. Hash the initial password using pgcrypto bcrypt (bf, cost 10)
    v_hash := crypt(v_password, gen_salt('bf', 10));

    -- 4. Create the auth.users record if not already present
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN
        INSERT INTO auth.users (
            id,
            instance_id,
            aud,
            role,
            email,
            encrypted_password,
            email_confirmed_at,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at
        ) VALUES (
            v_user_id,
            '00000000-0000-0000-0000-000000000000',
            'authenticated',
            'authenticated',
            v_email,
            v_hash,
            NOW(),
            '{"provider": "email", "providers": ["email"]}'::JSONB,
            '{"full_name": "Default Store Owner", "must_change_password": true}'::JSONB,
            NOW(),
            NOW()
        );
    ELSE
        SELECT id INTO v_user_id FROM auth.users WHERE email = v_email LIMIT 1;
    END IF;

    -- 5. Create/update the public.users owner profile with must_change_password = TRUE
    INSERT INTO public.users (
        id,
        company_id,
        branch_id,
        email,
        username,
        full_name,
        phone,
        password_hash,
        role,
        status,
        is_active,
        email_verified_at,
        must_change_password
    ) VALUES (
        v_user_id,
        v_company_id,
        v_branch_id,
        v_email,
        'owner',
        'Default Store Owner',
        '+254 700 000 000',
        v_hash,
        'owner',
        'active',
        TRUE,
        NOW(),
        TRUE
    )
    ON CONFLICT (id) DO UPDATE SET
        role = 'owner',
        status = 'active',
        is_active = TRUE,
        must_change_password = TRUE;
END$$;
