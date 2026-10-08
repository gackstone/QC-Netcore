-- ============================================================
-- 002_rls_policies.sql
-- Kenya POS System – Row Level Security Policies
-- ============================================================

-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================

CREATE OR REPLACE FUNCTION get_user_company_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT company_id FROM users WHERE id = auth.uid() AND deleted_at IS NULL LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION get_user_branch_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT branch_id FROM users WHERE id = auth.uid() AND deleted_at IS NULL LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION get_user_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT role FROM users WHERE id = auth.uid() AND deleted_at IS NULL LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION is_owner_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM users
        WHERE id = auth.uid()
          AND role IN ('owner', 'admin')
          AND deleted_at IS NULL
    );
$$;

CREATE OR REPLACE FUNCTION is_manager_or_above()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM users
        WHERE id = auth.uid()
          AND role IN ('owner', 'admin', 'manager')
          AND deleted_at IS NULL
    );
$$;

-- ============================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================

ALTER TABLE companies     ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches      ENABLE ROW LEVEL SECURITY;
ALTER TABLE users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories    ENABLE ROW LEVEL SECURITY;
ALTER TABLE products      ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers     ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales         ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items    ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases     ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses      ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs    ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- COMPANIES
-- ============================================================

CREATE POLICY "Users can view their own company"
    ON companies FOR SELECT
    USING (
        id = get_user_company_id()
    );

CREATE POLICY "Only owner can update company"
    ON companies FOR UPDATE
    USING (
        id = get_user_company_id() AND get_user_role() = 'owner'
    )
    WITH CHECK (
        id = get_user_company_id() AND get_user_role() = 'owner'
    );

-- ============================================================
-- BRANCHES
-- ============================================================

CREATE POLICY "Users can view branches in their company"
    ON branches FOR SELECT
    USING (
        company_id = get_user_company_id()
    );

CREATE POLICY "Managers and above can insert branches"
    ON branches FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can update branches"
    ON branches FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Only owner can delete branches"
    ON branches FOR DELETE
    USING (
        company_id = get_user_company_id() AND get_user_role() = 'owner'
    );

-- ============================================================
-- USERS
-- ============================================================

CREATE POLICY "Owner and admin can view all company users"
    ON users FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND (
            is_owner_or_admin()
            OR id = auth.uid()
        )
    );

CREATE POLICY "Owner can insert users"
    ON users FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id()
        AND get_user_role() = 'owner'
    );

CREATE POLICY "Owner can update users"
    ON users FOR UPDATE
    USING (
        company_id = get_user_company_id()
        AND get_user_role() = 'owner'
    )
    WITH CHECK (
        company_id = get_user_company_id()
        AND get_user_role() = 'owner'
    );

CREATE POLICY "Users can update their own profile"
    ON users FOR UPDATE
    USING (
        id = auth.uid() AND company_id = get_user_company_id()
    )
    WITH CHECK (
        id = auth.uid() AND company_id = get_user_company_id()
    );

CREATE POLICY "Only owner can delete users"
    ON users FOR DELETE
    USING (
        company_id = get_user_company_id()
        AND get_user_role() = 'owner'
        AND id != auth.uid()
    );

-- ============================================================
-- ROLES
-- ============================================================

CREATE POLICY "Owner and admin can view company roles"
    ON roles FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_owner_or_admin()
    );

CREATE POLICY "Owner and admin can insert roles"
    ON roles FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_owner_or_admin()
    );

CREATE POLICY "Owner and admin can update roles"
    ON roles FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_owner_or_admin()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_owner_or_admin()
    );

CREATE POLICY "Owner can delete non-system roles"
    ON roles FOR DELETE
    USING (
        company_id = get_user_company_id()
        AND get_user_role() = 'owner'
        AND is_system = FALSE
    );

-- ============================================================
-- CATEGORIES
-- ============================================================

CREATE POLICY "All users can view categories in their company"
    ON categories FOR SELECT
    USING (
        company_id = get_user_company_id()
    );

CREATE POLICY "Managers and above can insert categories"
    ON categories FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can update categories"
    ON categories FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can delete categories"
    ON categories FOR DELETE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- PRODUCTS
-- ============================================================

CREATE POLICY "All users can view products in their company"
    ON products FOR SELECT
    USING (
        company_id = get_user_company_id()
    );

CREATE POLICY "Managers and above can insert products"
    ON products FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can update products"
    ON products FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can delete products"
    ON products FOR DELETE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- CUSTOMERS
-- ============================================================

CREATE POLICY "Manager and above can view customers"
    ON customers FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can insert customers"
    ON customers FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can update customers"
    ON customers FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can delete customers"
    ON customers FOR DELETE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- SUPPLIERS
-- ============================================================

CREATE POLICY "Managers and above can view suppliers"
    ON suppliers FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can insert suppliers"
    ON suppliers FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can update suppliers"
    ON suppliers FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can delete suppliers"
    ON suppliers FOR DELETE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- STOCK MOVEMENTS
-- ============================================================

CREATE POLICY "Manager and above can view stock movements"
    ON stock_movements FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can insert stock movements"
    ON stock_movements FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- SALES
-- ============================================================

CREATE POLICY "All authenticated users can view sales in their company"
    ON sales FOR SELECT
    USING (
        company_id = get_user_company_id()
    );

CREATE POLICY "Cashier and above can insert sales"
    ON sales FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id()
        AND get_user_role() IN ('owner', 'admin', 'manager', 'cashier')
    );

CREATE POLICY "Managers and above can update sales"
    ON sales FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can delete sales"
    ON sales FOR DELETE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- SALE ITEMS
-- ============================================================

CREATE POLICY "All authenticated users can view sale items"
    ON sale_items FOR SELECT
    USING (
        company_id = get_user_company_id()
    );

CREATE POLICY "Cashier and above can insert sale items"
    ON sale_items FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id()
        AND get_user_role() IN ('owner', 'admin', 'manager', 'cashier')
    );

-- ============================================================
-- PURCHASES
-- ============================================================

CREATE POLICY "Manager and above can view purchases"
    ON purchases FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can insert purchases"
    ON purchases FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can update purchases"
    ON purchases FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can delete purchases"
    ON purchases FOR DELETE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- PURCHASE ITEMS
-- ============================================================

CREATE POLICY "Manager and above can view purchase items"
    ON purchase_items FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can insert purchase items"
    ON purchase_items FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- EXPENSES
-- ============================================================

CREATE POLICY "Manager and above can view expenses"
    ON expenses FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can insert expenses"
    ON expenses FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can update expenses"
    ON expenses FOR UPDATE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    )
    WITH CHECK (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

CREATE POLICY "Managers and above can delete expenses"
    ON expenses FOR DELETE
    USING (
        company_id = get_user_company_id() AND is_manager_or_above()
    );

-- ============================================================
-- AUDIT LOGS
-- ============================================================

CREATE POLICY "Owner and admin can view audit logs"
    ON audit_logs FOR SELECT
    USING (
        company_id = get_user_company_id()
        AND is_owner_or_admin()
    );

CREATE POLICY "System can insert audit logs"
    ON audit_logs FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id()
        OR company_id IS NULL
    );
