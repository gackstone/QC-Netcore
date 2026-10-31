-- ============================================================
-- 020_business_onboarding_and_subscriptions.sql
-- QC POS — Business Onboarding, Subscriptions & Tenant Isolation
-- 100% Additive, Idempotent, and Non-Destructive
-- ============================================================

BEGIN;

-- 1. Additive columns on companies for merchant onboarding metadata
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'business_sector'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN business_sector TEXT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'business_type'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN business_type TEXT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'business_niches'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN business_niches JSONB DEFAULT '[]'::jsonb;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'county'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN county TEXT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'town'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN town TEXT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'branch_count_band'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN branch_count_band TEXT DEFAULT '1';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'onboarding_completed_at'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN onboarding_completed_at TIMESTAMPTZ;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'companies' AND column_name = 'feature_flags'
    ) THEN
        ALTER TABLE public.companies ADD COLUMN feature_flags JSONB DEFAULT '{}'::jsonb;
    END IF;
END$$;

-- 2. Subscriptions table (one subscription per company)
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id                  UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    plan                        TEXT NOT NULL DEFAULT 'standard',
    billing_interval            TEXT NOT NULL DEFAULT 'monthly',
    status                      TEXT NOT NULL DEFAULT 'trialing',
    trial_starts_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    trial_ends_at               TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    current_period_starts_at    TIMESTAMPTZ,
    current_period_ends_at      TIMESTAMPTZ,
    is_complimentary            BOOLEAN NOT NULL DEFAULT FALSE,
    complimentary_reason        TEXT,
    metadata                    JSONB DEFAULT '{}'::jsonb,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_subscriptions_company_id UNIQUE (company_id)
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_company_id ON public.subscriptions (company_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON public.subscriptions (status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_trial_ends_at ON public.subscriptions (trial_ends_at);

-- 3. Subscription Payments table (history of M-Pesa STK pushes / renewals)
CREATE TABLE IF NOT EXISTS public.subscription_payments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id          UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    subscription_id     UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
    amount              NUMERIC(12, 2) NOT NULL,
    currency            TEXT NOT NULL DEFAULT 'KES',
    plan                TEXT NOT NULL,
    billing_interval    TEXT NOT NULL DEFAULT 'monthly',
    payment_method      TEXT NOT NULL DEFAULT 'mpesa',
    phone_masked        TEXT,
    external_reference  TEXT,
    provider            TEXT NOT NULL DEFAULT 'payhero',
    status              TEXT NOT NULL DEFAULT 'pending',
    callback_payload    JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_payments_external_ref 
    ON public.subscription_payments (external_reference) 
    WHERE external_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscription_payments_company_id 
    ON public.subscription_payments (company_id);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status 
    ON public.subscription_payments (status);

-- 4. Enable Row Level Security (RLS) on subscriptions and payments
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

-- Subscriptions Policies
DROP POLICY IF EXISTS "Users can view own company subscription" ON public.subscriptions;
CREATE POLICY "Users can view own company subscription"
    ON public.subscriptions FOR SELECT
    USING (
        company_id = get_user_company_id()
    );

DROP POLICY IF EXISTS "Owners and admins can update own company subscription" ON public.subscriptions;
CREATE POLICY "Owners and admins can update own company subscription"
    ON public.subscriptions FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_owner_or_admin()
    );

-- Subscription Payments Policies
DROP POLICY IF EXISTS "Users can view own company subscription payments" ON public.subscription_payments;
CREATE POLICY "Users can view own company subscription payments"
    ON public.subscription_payments FOR SELECT
    USING (
        company_id = get_user_company_id()
    );

DROP POLICY IF EXISTS "Owners and admins can initiate subscription payments" ON public.subscription_payments;
CREATE POLICY "Owners and admins can initiate subscription payments"
    ON public.subscription_payments FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_owner_or_admin()
    );

-- 5. Grant permissions to service_role and authenticated users
GRANT ALL ON public.subscriptions TO service_role;
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscription_payments TO service_role;
GRANT SELECT, INSERT ON public.subscription_payments TO authenticated;

-- 6. Atomic Merchant Tenant Provisioning Function
-- Guarantees atomic transaction: company + branch + owner profile + default roles + categories + units + trial subscription
CREATE OR REPLACE FUNCTION public.create_merchant_tenant(
    p_user_id UUID,
    p_email TEXT,
    p_company_name TEXT,
    p_owner_full_name TEXT,
    p_phone TEXT DEFAULT NULL,
    p_business_sector TEXT DEFAULT 'Retail & General Merchant',
    p_business_type TEXT DEFAULT 'General Retail',
    p_business_niches JSONB DEFAULT '[]'::jsonb,
    p_county TEXT DEFAULT 'Nairobi',
    p_town TEXT DEFAULT 'Nairobi',
    p_branch_name TEXT DEFAULT 'Main Branch',
    p_branch_count_band TEXT DEFAULT '1',
    p_plan TEXT DEFAULT 'standard',
    p_billing_interval TEXT DEFAULT 'monthly',
    p_is_complimentary BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_company_id UUID;
    v_branch_id UUID;
    v_subscription_id UUID;
    v_trial_ends_at TIMESTAMPTZ := NOW() + INTERVAL '30 days';
    v_clean_email TEXT := LOWER(TRIM(p_email));
    v_clean_company_name TEXT := TRIM(p_company_name);
    v_clean_owner_name TEXT := TRIM(p_owner_full_name);
BEGIN
    -- Input validations
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'user_id is required';
    END IF;
    IF v_clean_email IS NULL OR LENGTH(v_clean_email) < 3 THEN
        RAISE EXCEPTION 'valid email is required';
    END IF;
    IF v_clean_company_name IS NULL OR LENGTH(v_clean_company_name) < 2 THEN
        RAISE EXCEPTION 'company name must be at least 2 characters';
    END IF;
    IF v_clean_owner_name IS NULL OR LENGTH(v_clean_owner_name) < 2 THEN
        RAISE EXCEPTION 'owner full name must be at least 2 characters';
    END IF;

    -- 1. Create Company
    INSERT INTO public.companies (
        name,
        phone,
        email,
        address,
        city,
        country,
        currency,
        tax_number,
        settings,
        business_sector,
        business_type,
        business_niches,
        county,
        town,
        branch_count_band,
        onboarding_completed_at
    ) VALUES (
        v_clean_company_name,
        p_phone,
        v_clean_email,
        COALESCE(p_town, 'Nairobi'),
        COALESCE(p_town, 'Nairobi'),
        'Kenya',
        'KES',
        NULL,
        jsonb_build_object(
            'tax_rate', 16.0,
            'tax_inclusive', false,
            'low_stock_threshold', 10,
            'currency', 'KES',
            'receipt_header', v_clean_company_name,
            'receipt_footer', 'Thank you for your business!'
        ),
        p_business_sector,
        p_business_type,
        COALESCE(p_business_niches, '[]'::jsonb),
        p_county,
        p_town,
        COALESCE(p_branch_count_band, '1'),
        NOW()
    )
    RETURNING id INTO v_company_id;

    -- 2. Create Default Branch
    INSERT INTO public.branches (
        company_id,
        name,
        phone,
        email,
        address,
        city,
        is_active
    ) VALUES (
        v_company_id,
        COALESCE(NULLIF(TRIM(p_branch_name), ''), 'Main Branch'),
        p_phone,
        v_clean_email,
        COALESCE(p_town, 'Nairobi'),
        COALESCE(p_town, 'Nairobi'),
        TRUE
    )
    RETURNING id INTO v_branch_id;

    -- 3. Upsert Owner Profile in public.users
    INSERT INTO public.users (
        id,
        company_id,
        branch_id,
        email,
        full_name,
        phone,
        role,
        is_active
    ) VALUES (
        p_user_id,
        v_company_id,
        v_branch_id,
        v_clean_email,
        v_clean_owner_name,
        p_phone,
        'owner',
        TRUE
    )
    ON CONFLICT (id) DO UPDATE SET
        company_id = EXCLUDED.company_id,
        branch_id = EXCLUDED.branch_id,
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        phone = COALESCE(EXCLUDED.phone, users.phone),
        role = 'owner',
        is_active = TRUE,
        deleted_at = NULL;

    -- 4. Seed Standard Default Roles (if not existing for this company)
    INSERT INTO public.roles (company_id, name, description, permissions, is_system)
    VALUES
        (
            v_company_id,
            'Manager',
            'Branch operations manager with inventory and sales management access',
            '["pos.access", "inventory.manage", "reports.view", "customers.manage", "suppliers.manage"]'::jsonb,
            TRUE
        ),
        (
            v_company_id,
            'Cashier',
            'Checkout and cash register access',
            '["pos.access", "sales.create", "customers.view"]'::jsonb,
            TRUE
        )
    ON CONFLICT DO NOTHING;

    -- 5. Seed Starter Product Categories based on business sector
    IF p_business_sector ILIKE '%pharmacy%' OR p_business_sector ILIKE '%chemist%' THEN
        INSERT INTO public.categories (company_id, name, sort_order) VALUES
            (v_company_id, 'Prescription Medicines', 1),
            (v_company_id, 'Over the Counter (OTC)', 2),
            (v_company_id, 'Personal Care & Hygiene', 3),
            (v_company_id, 'First Aid & Medical Supplies', 4),
            (v_company_id, 'Vitamins & Supplements', 5)
        ON CONFLICT DO NOTHING;
    ELSIF p_business_sector ILIKE '%restaurant%' OR p_business_sector ILIKE '%food%' OR p_business_sector ILIKE '%caf%' THEN
        INSERT INTO public.categories (company_id, name, sort_order) VALUES
            (v_company_id, 'Hot Meals & Mains', 1),
            (v_company_id, 'Beverages & Drinks', 2),
            (v_company_id, 'Snacks & Sides', 3),
            (v_company_id, 'Breakfast & Pastries', 4),
            (v_company_id, 'Desserts', 5)
        ON CONFLICT DO NOTHING;
    ELSIF p_business_sector ILIKE '%bar%' OR p_business_sector ILIKE '%lounge%' OR p_business_sector ILIKE '%spirits%' THEN
        INSERT INTO public.categories (company_id, name, sort_order) VALUES
            (v_company_id, 'Beers & Ciders', 1),
            (v_company_id, 'Whiskies & Bourbons', 2),
            (v_company_id, 'Wines & Champagnes', 3),
            (v_company_id, 'Vodka & Gin', 4),
            (v_company_id, 'Soft Drinks & Mixers', 5)
        ON CONFLICT DO NOTHING;
    ELSIF p_business_sector ILIKE '%hardware%' OR p_business_sector ILIKE '%construction%' THEN
        INSERT INTO public.categories (company_id, name, sort_order) VALUES
            (v_company_id, 'Building Materials', 1),
            (v_company_id, 'Plumbing & Fittings', 2),
            (v_company_id, 'Electrical & Lighting', 3),
            (v_company_id, 'Paints & Finishes', 4),
            (v_company_id, 'Hand & Power Tools', 5)
        ON CONFLICT DO NOTHING;
    ELSIF p_business_sector ILIKE '%boutique%' OR p_business_sector ILIKE '%apparel%' OR p_business_sector ILIKE '%footwear%' THEN
        INSERT INTO public.categories (company_id, name, sort_order) VALUES
            (v_company_id, 'Men Clothing', 1),
            (v_company_id, 'Women Clothing', 2),
            (v_company_id, 'Footwear & Shoes', 3),
            (v_company_id, 'Bags & Accessories', 4),
            (v_company_id, 'Kids & Infants', 5)
        ON CONFLICT DO NOTHING;
    ELSIF p_business_sector ILIKE '%supermarket%' OR p_business_sector ILIKE '%grocery%' THEN
        INSERT INTO public.categories (company_id, name, sort_order) VALUES
            (v_company_id, 'Packaged Foods & Grains', 1),
            (v_company_id, 'Dairy & Refrigerated', 2),
            (v_company_id, 'Beverages & Soft Drinks', 3),
            (v_company_id, 'Snacks & Confectionery', 4),
            (v_company_id, 'Household & Cleaning', 5)
        ON CONFLICT DO NOTHING;
    ELSE
        INSERT INTO public.categories (company_id, name, sort_order) VALUES
            (v_company_id, 'General Merchandise', 1),
            (v_company_id, 'Fast Moving Goods', 2),
            (v_company_id, 'Specialty Items', 3),
            (v_company_id, 'Services', 4)
        ON CONFLICT DO NOTHING;
    END IF;

    -- 6. Seed 30-Day Free Trial Subscription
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
        v_company_id,
        COALESCE(p_plan, 'standard'),
        COALESCE(p_billing_interval, 'monthly'),
        CASE WHEN p_is_complimentary THEN 'active' ELSE 'trialing' END,
        NOW(),
        CASE WHEN p_is_complimentary THEN NOW() + INTERVAL '100 years' ELSE v_trial_ends_at END,
        NOW(),
        CASE WHEN p_is_complimentary THEN NOW() + INTERVAL '100 years' ELSE v_trial_ends_at END,
        COALESCE(p_is_complimentary, FALSE),
        CASE WHEN p_is_complimentary THEN 'Founders complimentary permanent access' ELSE NULL END
    )
    ON CONFLICT (company_id) DO UPDATE SET
        plan = EXCLUDED.plan,
        status = EXCLUDED.status,
        updated_at = NOW()
    RETURNING id INTO v_subscription_id;

    RETURN jsonb_build_object(
        'ok', TRUE,
        'company_id', v_company_id,
        'branch_id', v_branch_id,
        'user_id', p_user_id,
        'subscription_id', v_subscription_id,
        'trial_ends_at', v_trial_ends_at,
        'plan', COALESCE(p_plan, 'standard'),
        'status', CASE WHEN p_is_complimentary THEN 'active' ELSE 'trialing' END
    );
END;
$$;

-- 7. Notify PostgREST to reload schema cache immediately
NOTIFY pgrst, 'reload schema';

COMMIT;
