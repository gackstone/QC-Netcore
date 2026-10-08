-- ============================================================
-- 001_initial_schema.sql
-- Kenya POS System – Initial Database Schema
-- ============================================================

-- UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- ENUM TYPES
-- ============================================================

CREATE TYPE user_role AS ENUM ('owner', 'admin', 'manager', 'cashier', 'viewer');

CREATE TYPE payment_method AS ENUM ('cash', 'mpesa', 'card', 'bank_transfer', 'credit');

CREATE TYPE sale_status AS ENUM ('pending', 'completed', 'cancelled', 'refunded');

CREATE TYPE purchase_status AS ENUM ('draft', 'ordered', 'received', 'cancelled');

CREATE TYPE stock_movement_type AS ENUM ('purchase', 'sale', 'adjustment', 'return', 'transfer', 'damage');

-- ============================================================
-- TABLES
-- ============================================================

-- Companies
CREATE TABLE companies (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name            TEXT NOT NULL,
    phone           TEXT,
    email           TEXT,
    address         TEXT,
    city            TEXT,
    country         TEXT NOT NULL DEFAULT 'Kenya',
    currency        TEXT NOT NULL DEFAULT 'KES',
    tax_number      TEXT,
    logo_url        TEXT,
    settings        JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE UNIQUE INDEX idx_companies_name ON companies (name) WHERE deleted_at IS NULL;

-- Branches
CREATE TABLE branches (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    name            TEXT NOT NULL,
    phone           TEXT,
    email           TEXT,
    address         TEXT,
    city            TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_branches_company_id ON branches (company_id);
CREATE UNIQUE INDEX idx_branches_company_name ON branches (company_id, name) WHERE deleted_at IS NULL;

-- Users (extends Supabase auth.users)
CREATE TABLE users (
    id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    company_id      UUID NOT NULL REFERENCES companies(id),
    branch_id       UUID REFERENCES branches(id),
    email           TEXT NOT NULL,
    full_name       TEXT NOT NULL,
    phone           TEXT,
    role            user_role NOT NULL DEFAULT 'cashier',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    avatar_url      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_users_company_id ON users (company_id);
CREATE INDEX idx_users_branch_id ON users (branch_id);
CREATE INDEX idx_users_role ON users (role);
CREATE UNIQUE INDEX idx_users_email ON users (email) WHERE deleted_at IS NULL;

-- Roles (custom permission sets)
CREATE TABLE roles (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    name            TEXT NOT NULL,
    description     TEXT,
    permissions     JSONB NOT NULL DEFAULT '[]',
    is_system       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_roles_company_id ON roles (company_id);
CREATE UNIQUE INDEX idx_roles_company_name ON roles (company_id, name) WHERE deleted_at IS NULL;

-- Categories
CREATE TABLE categories (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    parent_id       UUID REFERENCES categories(id),
    name            TEXT NOT NULL,
    description     TEXT,
    icon            TEXT,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_categories_company_id ON categories (company_id);
CREATE INDEX idx_categories_parent_id ON categories (parent_id);
CREATE UNIQUE INDEX idx_categories_company_name ON categories (company_id, name) WHERE deleted_at IS NULL;

-- Products
CREATE TABLE products (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    category_id     UUID REFERENCES categories(id),
    name            TEXT NOT NULL,
    description     TEXT,
    sku             TEXT,
    barcode         TEXT,
    unit_price      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    cost_price      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_rate        NUMERIC(5, 2) NOT NULL DEFAULT 16.00,
    unit            TEXT NOT NULL DEFAULT 'pcs',
    min_stock       INTEGER NOT NULL DEFAULT 0,
    max_stock       INTEGER,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    image_url       TEXT,
    attributes      JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_products_company_id ON products (company_id);
CREATE INDEX idx_products_category_id ON products (category_id);
CREATE INDEX idx_products_sku ON products (sku) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_barcode ON products (barcode) WHERE barcode IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX idx_products_company_name ON products (company_id, name) WHERE deleted_at IS NULL;

-- Customers
CREATE TABLE customers (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    full_name       TEXT NOT NULL,
    phone           TEXT,
    email           TEXT,
    address         TEXT,
    tax_number      TEXT,
    credit_limit    NUMERIC(12, 2) NOT NULL DEFAULT 0,
    current_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
    notes           TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_customers_company_id ON customers (company_id);
CREATE INDEX idx_customers_phone ON customers (phone) WHERE phone IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX idx_customers_company_name ON customers (company_id, full_name) WHERE deleted_at IS NULL;

-- Suppliers
CREATE TABLE suppliers (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    name            TEXT NOT NULL,
    contact_person  TEXT,
    phone           TEXT,
    email           TEXT,
    address         TEXT,
    city            TEXT,
    tax_number      TEXT,
    payment_terms   TEXT,
    notes           TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_suppliers_company_id ON suppliers (company_id);
CREATE UNIQUE INDEX idx_suppliers_company_name ON suppliers (company_id, name) WHERE deleted_at IS NULL;

-- Stock Movements
CREATE TABLE stock_movements (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    branch_id       UUID NOT NULL REFERENCES branches(id),
    product_id      UUID NOT NULL REFERENCES products(id),
    type            stock_movement_type NOT NULL,
    quantity        INTEGER NOT NULL,
    reference_id    UUID,
    reference_type  TEXT,
    notes           TEXT,
    performed_by    UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_stock_movements_company_id ON stock_movements (company_id);
CREATE INDEX idx_stock_movements_branch_id ON stock_movements (branch_id);
CREATE INDEX idx_stock_movements_product_id ON stock_movements (product_id);
CREATE INDEX idx_stock_movements_type ON stock_movements (type);
CREATE INDEX idx_stock_movements_reference ON stock_movements (reference_id, reference_type);
CREATE INDEX idx_stock_movements_created_at ON stock_movements (created_at);

-- Sales
CREATE TABLE sales (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    branch_id       UUID NOT NULL REFERENCES branches(id),
    customer_id     UUID REFERENCES customers(id),
    user_id         UUID NOT NULL REFERENCES users(id),
    invoice_number  TEXT NOT NULL,
    status          sale_status NOT NULL DEFAULT 'pending',
    payment_method  payment_method NOT NULL DEFAULT 'cash',
    subtotal        NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount    NUMERIC(12, 2) NOT NULL DEFAULT 0,
    amount_paid     NUMERIC(12, 2) NOT NULL DEFAULT 0,
    change_amount   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    mpesa_reference TEXT,
    notes           TEXT,
    sale_date       DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_sales_company_id ON sales (company_id);
CREATE INDEX idx_sales_branch_id ON sales (branch_id);
CREATE INDEX idx_sales_customer_id ON sales (customer_id);
CREATE INDEX idx_sales_user_id ON sales (user_id);
CREATE INDEX idx_sales_status ON sales (status);
CREATE INDEX idx_sales_sale_date ON sales (sale_date);
CREATE INDEX idx_sales_invoice_number ON sales (invoice_number);
CREATE UNIQUE INDEX idx_sales_company_invoice ON sales (company_id, invoice_number) WHERE deleted_at IS NULL;

-- Sale Items
CREATE TABLE sale_items (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    sale_id         UUID NOT NULL REFERENCES sales(id),
    product_id      UUID NOT NULL REFERENCES products(id),
    product_name    TEXT NOT NULL,
    quantity        INTEGER NOT NULL,
    unit_price      NUMERIC(12, 2) NOT NULL,
    cost_price      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_rate        NUMERIC(5, 2) NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_rate   NUMERIC(5, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total           NUMERIC(12, 2) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_sale_items_company_id ON sale_items (company_id);
CREATE INDEX idx_sale_items_sale_id ON sale_items (sale_id);
CREATE INDEX idx_sale_items_product_id ON sale_items (product_id);

-- Purchases
CREATE TABLE purchases (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    branch_id       UUID NOT NULL REFERENCES branches(id),
    supplier_id     UUID REFERENCES suppliers(id),
    user_id         UUID NOT NULL REFERENCES users(id),
    purchase_number TEXT NOT NULL,
    status          purchase_status NOT NULL DEFAULT 'draft',
    payment_method  payment_method NOT NULL DEFAULT 'cash',
    subtotal        NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount    NUMERIC(12, 2) NOT NULL DEFAULT 0,
    amount_paid     NUMERIC(12, 2) NOT NULL DEFAULT 0,
    notes           TEXT,
    purchase_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    received_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_purchases_company_id ON purchases (company_id);
CREATE INDEX idx_purchases_branch_id ON purchases (branch_id);
CREATE INDEX idx_purchases_supplier_id ON purchases (supplier_id);
CREATE INDEX idx_purchases_user_id ON purchases (user_id);
CREATE INDEX idx_purchases_status ON purchases (status);
CREATE INDEX idx_purchases_purchase_date ON purchases (purchase_date);
CREATE UNIQUE INDEX idx_purchases_company_number ON purchases (company_id, purchase_number) WHERE deleted_at IS NULL;

-- Purchase Items
CREATE TABLE purchase_items (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    purchase_id     UUID NOT NULL REFERENCES purchases(id),
    product_id      UUID NOT NULL REFERENCES products(id),
    product_name    TEXT NOT NULL,
    quantity        INTEGER NOT NULL,
    received_qty    INTEGER NOT NULL DEFAULT 0,
    unit_cost       NUMERIC(12, 2) NOT NULL,
    tax_rate        NUMERIC(5, 2) NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total           NUMERIC(12, 2) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_purchase_items_company_id ON purchase_items (company_id);
CREATE INDEX idx_purchase_items_purchase_id ON purchase_items (purchase_id);
CREATE INDEX idx_purchase_items_product_id ON purchase_items (product_id);

-- Expenses
CREATE TABLE expenses (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID NOT NULL REFERENCES companies(id),
    branch_id       UUID NOT NULL REFERENCES branches(id),
    category        TEXT NOT NULL,
    description     TEXT NOT NULL,
    amount          NUMERIC(12, 2) NOT NULL,
    payment_method  payment_method NOT NULL DEFAULT 'cash',
    receipt_url     TEXT,
    expense_date    DATE NOT NULL DEFAULT CURRENT_DATE,
    user_id         UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_expenses_company_id ON expenses (company_id);
CREATE INDEX idx_expenses_branch_id ON expenses (branch_id);
CREATE INDEX idx_expenses_user_id ON expenses (user_id);
CREATE INDEX idx_expenses_expense_date ON expenses (expense_date);
CREATE INDEX idx_expenses_category ON expenses (category);

-- Audit Logs
CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id      UUID REFERENCES companies(id),
    user_id         UUID REFERENCES users(id),
    table_name      TEXT NOT NULL,
    record_id       UUID,
    action          TEXT NOT NULL,
    old_data        JSONB,
    new_data        JSONB,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_company_id ON audit_logs (company_id);
CREATE INDEX idx_audit_logs_user_id ON audit_logs (user_id);
CREATE INDEX idx_audit_logs_table_name ON audit_logs (table_name);
CREATE INDEX idx_audit_logs_record_id ON audit_logs (record_id);
CREATE INDEX idx_audit_logs_action ON audit_logs (action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs (created_at);
