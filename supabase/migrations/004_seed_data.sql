-- ============================================================
-- 004_seed_data.sql
-- Kenya POS System – Seed Data
-- ============================================================

-- ============================================================
-- DEFAULT COMPANY
-- ============================================================

INSERT INTO companies (id, name, phone, email, address, city, country, currency, settings)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'Kenya POS Demo',
    '+254 700 000 000',
    'info@kenyapos.co.ke',
    'Moi Avenue',
    'Nairobi',
    'Kenya',
    'KES',
    '{
        "tax_rate": 16.00,
        "tax_inclusive": false,
        "receipt_footer": "Asante sana! Karibu tena.",
        "receipt_header": "Kenya POS Demo",
        "mpesa_enabled": true,
        "low_stock_threshold": 10
    }'::JSONB
);

-- ============================================================
-- DEFAULT BRANCH
-- ============================================================

INSERT INTO branches (id, company_id, name, phone, email, address, city, is_active)
VALUES (
    'b0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'Main Branch',
    '+254 700 000 001',
    'main@kenyapos.co.ke',
    'Moi Avenue, Nairobi CBD',
    'Nairobi',
    TRUE
);

-- ============================================================
-- DEFAULT ADMIN USER
-- Reference auth.users UUID – replace with actual auth user
-- ============================================================

-- NOTE: The user must first sign up via Supabase Auth.
-- Replace the UUID below with the actual auth.users ID.
-- This seed creates the profile record linking to auth.users.

INSERT INTO users (id, company_id, branch_id, email, full_name, phone, role, is_active)
VALUES (
    'c0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-000000000001',
    'admin@kenyapos.co.ke',
    'System Admin',
    '+254 700 000 000',
    'owner',
    TRUE
);

-- ============================================================
-- DEFAULT ROLE WITH ALL PERMISSIONS
-- ============================================================

INSERT INTO roles (id, company_id, name, description, permissions, is_system)
VALUES (
    'd0000000-0000-0000-0000-000000000001',
    'a0000000-0000-0000-0000-000000000001',
    'Owner',
    'Full access to all system features',
    '[
        "companies.view", "companies.edit",
        "branches.view", "branches.create", "branches.edit", "branches.delete",
        "users.view", "users.create", "users.edit", "users.delete",
        "roles.view", "roles.create", "roles.edit", "roles.delete",
        "products.view", "products.create", "products.edit", "products.delete",
        "categories.view", "categories.create", "categories.edit", "categories.delete",
        "customers.view", "customers.create", "customers.edit", "customers.delete",
        "suppliers.view", "suppliers.create", "suppliers.edit", "suppliers.delete",
        "sales.view", "sales.create", "sales.edit", "sales.delete", "sales.refund",
        "purchases.view", "purchases.create", "purchases.edit", "purchases.delete", "purchases.receive",
        "stock.view", "stock.adjust",
        "expenses.view", "expenses.create", "expenses.edit", "expenses.delete",
        "reports.view", "reports.export",
        "audit.view",
        "settings.view", "settings.edit"
    ]'::JSONB,
    TRUE
);

-- ============================================================
-- SAMPLE CATEGORIES
-- ============================================================

INSERT INTO categories (company_id, name, description, sort_order) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'Groceries',       'Everyday food and household items',   1),
    ('a0000000-0000-0000-0000-000000000001', 'Beverages',       'Drinks, juices, and refreshments',    2),
    ('a0000000-0000-0000-0000-000000000001', 'Dairy & Bakery',  'Milk, bread, and baked goods',        3),
    ('a0000000-0000-0000-0000-000000000001', 'Snacks',          'Chips, biscuits, and confectionery',  4),
    ('a0000000-0000-0000-0000-000000000001', 'Personal Care',   'Toiletries and hygiene products',     5),
    ('a0000000-0000-0000-0000-000000000001', 'Cleaning',        'Detergents and cleaning supplies',    6),
    ('a0000000-0000-0000-0000-000000000001', 'Electronics',     'Phone accessories and gadgets',       7),
    ('a0000000-0000-0000-0000-000000000001', 'Stationery',      'Pens, books, and office supplies',    8);
