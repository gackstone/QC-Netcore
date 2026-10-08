-- ============================================================
-- 003_functions_and_triggers.sql
-- Kenya POS System – Database Functions & Triggers
-- ============================================================

-- ============================================================
-- TRIGGER: auto_update_updated_at
-- ============================================================

CREATE OR REPLACE FUNCTION auto_update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- Attach to all tables with updated_at
CREATE TRIGGER trg_companies_updated_at
    BEFORE UPDATE ON companies
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_branches_updated_at
    BEFORE UPDATE ON branches
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_roles_updated_at
    BEFORE UPDATE ON roles
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_categories_updated_at
    BEFORE UPDATE ON categories
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_suppliers_updated_at
    BEFORE UPDATE ON suppliers
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_stock_movements_updated_at
    BEFORE UPDATE ON stock_movements
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_sales_updated_at
    BEFORE UPDATE ON sales
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_sale_items_updated_at
    BEFORE UPDATE ON sale_items
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_purchases_updated_at
    BEFORE UPDATE ON purchases
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_purchase_items_updated_at
    BEFORE UPDATE ON purchase_items
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

CREATE TRIGGER trg_expenses_updated_at
    BEFORE UPDATE ON expenses
    FOR EACH ROW EXECUTE FUNCTION auto_update_updated_at();

-- ============================================================
-- TRIGGER: auto_create_audit_log
-- ============================================================

CREATE OR REPLACE FUNCTION auto_create_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_company_id UUID;
    v_user_id UUID;
    v_table_name TEXT;
    v_record_id UUID;
    v_action TEXT;
    v_old_data JSONB;
    v_new_data JSONB;
BEGIN
    v_table_name := TG_TABLE_NAME;

    IF TG_OP = 'INSERT' THEN
        v_action := 'INSERT';
        v_record_id := NEW.id;
        v_new_data := to_jsonb(NEW);
        v_old_data := NULL;
        v_user_id := auth.uid();
    ELSIF TG_OP = 'UPDATE' THEN
        v_action := 'UPDATE';
        v_record_id := NEW.id;
        v_old_data := to_jsonb(OLD);
        v_new_data := to_jsonb(NEW);
        v_user_id := auth.uid();
    ELSIF TG_OP = 'DELETE' THEN
        v_action := 'DELETE';
        v_record_id := OLD.id;
        v_old_data := to_jsonb(OLD);
        v_new_data := NULL;
        v_user_id := auth.uid();
    END IF;

    IF TG_TABLE_NAME = 'companies' THEN
        v_company_id := COALESCE(NEW.id, OLD.id);
    ELSE
        v_company_id := COALESCE(NEW.company_id, OLD.company_id);
    END IF;

    INSERT INTO audit_logs (company_id, user_id, table_name, record_id, action, old_data, new_data)
    VALUES (v_company_id, v_user_id, v_table_name, v_record_id, v_action, v_old_data, v_new_data);

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

-- Attach audit triggers to key tables
CREATE TRIGGER trg_audit_companies
    AFTER INSERT OR UPDATE OR DELETE ON companies
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_branches
    AFTER INSERT OR UPDATE OR DELETE ON branches
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_users
    AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_products
    AFTER INSERT OR UPDATE OR DELETE ON products
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_customers
    AFTER INSERT OR UPDATE OR DELETE ON customers
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_suppliers
    AFTER INSERT OR UPDATE OR DELETE ON suppliers
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_sales
    AFTER INSERT OR UPDATE OR DELETE ON sales
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_purchases
    AFTER INSERT OR UPDATE OR DELETE ON purchases
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_expenses
    AFTER INSERT OR UPDATE OR DELETE ON expenses
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

CREATE TRIGGER trg_audit_stock_movements
    AFTER INSERT OR UPDATE OR DELETE ON stock_movements
    FOR EACH ROW EXECUTE FUNCTION auto_create_audit_log();

-- ============================================================
-- FUNCTION: get_product_stock
-- Returns current stock level for a product in a branch
-- ============================================================

CREATE OR REPLACE FUNCTION get_product_stock(
    p_product_id UUID,
    p_branch_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT COALESCE(
        SUM(
            CASE
                WHEN type IN ('purchase', 'return') THEN quantity
                WHEN type IN ('sale', 'damage', 'transfer') THEN -quantity
                WHEN type = 'adjustment' THEN quantity
                ELSE 0
            END
        ),
        0
    )::INTEGER
    FROM stock_movements
    WHERE product_id = p_product_id
      AND deleted_at IS NULL
      AND (p_branch_id IS NULL OR branch_id = p_branch_id);
$$;

-- ============================================================
-- FUNCTION: adjust_stock
-- Creates a stock adjustment movement
-- ============================================================

CREATE OR REPLACE FUNCTION adjust_stock(
    p_company_id UUID,
    p_branch_id UUID,
    p_product_id UUID,
    p_new_quantity INTEGER,
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_stock INTEGER;
    v_difference INTEGER;
    v_movement_id UUID;
BEGIN
    v_current_stock := get_product_stock(p_product_id, p_branch_id);
    v_difference := p_new_quantity - v_current_stock;

    IF v_difference = 0 THEN
        RETURN NULL;
    END IF;

    INSERT INTO stock_movements (
        company_id, branch_id, product_id, type, quantity, notes, performed_by
    ) VALUES (
        p_company_id, p_branch_id, p_product_id, 'adjustment', v_difference, p_notes, auth.uid()
    ) RETURNING id INTO v_movement_id;

    RETURN v_movement_id;
END;
$$;

-- ============================================================
-- FUNCTION: create_sale_with_items
-- Atomically creates a sale with items and stock movements
-- ============================================================

CREATE OR REPLACE FUNCTION create_sale_with_items(
    p_company_id UUID,
    p_branch_id UUID,
    p_customer_id UUID,
    p_payment_method payment_method,
    p_items JSONB,
    p_discount_amount NUMERIC DEFAULT 0,
    p_amount_paid NUMERIC DEFAULT 0,
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_sale_id UUID;
    v_invoice_number TEXT;
    v_user_id UUID;
    v_subtotal NUMERIC(12, 2) := 0;
    v_tax_amount NUMERIC(12, 2) := 0;
    v_total_amount NUMERIC(12, 2) := 0;
    v_change_amount NUMERIC(12, 2) := 0;
    v_item JSONB;
    v_product RECORD;
    v_item_total NUMERIC(12, 2);
    v_item_tax NUMERIC(12, 2);
    v_discount NUMERIC(12, 2);
    v_discount_rate NUMERIC(5, 2);
BEGIN
    v_user_id := auth.uid();

    -- Generate invoice number: INV-YYYYMMDD-XXXXX
    v_invoice_number := 'INV-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' ||
        LPAD(
            (SELECT COALESCE(
                (SELECT COUNT(*) + 1 FROM sales
                 WHERE company_id = p_company_id
                   AND sale_date = CURRENT_DATE
                   AND deleted_at IS NULL),
                1
            ))::TEXT,
            5, '0'
        );

    -- Calculate totals from items
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        SELECT id, name, unit_price, cost_price, tax_rate
        INTO v_product
        FROM products
        WHERE id = (v_item->>'product_id')::UUID
          AND company_id = p_company_id
          AND deleted_at IS NULL;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
        END IF;

        v_item_tax := ROUND(v_product.unit_price * (v_item->>'quantity')::INTEGER * v_product.tax_rate / 100, 2);
        v_discount_rate := COALESCE((v_item->>'discount_rate')::NUMERIC, 0);
        v_discount := ROUND(v_product.unit_price * (v_item->>'quantity')::INTEGER * v_discount_rate / 100, 2);
        v_item_total := (v_product.unit_price * (v_item->>'quantity')::INTEGER) + v_item_tax - v_discount;

        v_subtotal := v_subtotal + (v_product.unit_price * (v_item->>'quantity')::INTEGER);
        v_tax_amount := v_tax_amount + v_item_tax;
    END LOOP;

    v_total_amount := v_subtotal + v_tax_amount - p_discount_amount;
    v_change_amount := GREATEST(p_amount_paid - v_total_amount, 0);

    -- Insert sale
    INSERT INTO sales (
        company_id, branch_id, customer_id, user_id, invoice_number,
        status, payment_method, subtotal, tax_amount, discount_amount,
        total_amount, amount_paid, change_amount, notes
    ) VALUES (
        p_company_id, p_branch_id, p_customer_id, v_user_id, v_invoice_number,
        'pending', p_payment_method, v_subtotal, v_tax_amount, p_discount_amount,
        v_total_amount, p_amount_paid, v_change_amount, p_notes
    ) RETURNING id INTO v_sale_id;

    -- Insert sale items and stock movements
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        SELECT id, name, unit_price, cost_price, tax_rate
        INTO v_product
        FROM products
        WHERE id = (v_item->>'product_id')::UUID
          AND company_id = p_company_id
          AND deleted_at IS NULL;

        v_item_tax := ROUND(v_product.unit_price * (v_item->>'quantity')::INTEGER * v_product.tax_rate / 100, 2);
        v_discount_rate := COALESCE((v_item->>'discount_rate')::NUMERIC, 0);
        v_discount := ROUND(v_product.unit_price * (v_item->>'quantity')::INTEGER * v_discount_rate / 100, 2);
        v_item_total := (v_product.unit_price * (v_item->>'quantity')::INTEGER) + v_item_tax - v_discount;

        INSERT INTO sale_items (
            company_id, sale_id, product_id, product_name, quantity,
            unit_price, cost_price, tax_rate, tax_amount,
            discount_rate, discount_amount, total
        ) VALUES (
            p_company_id, v_sale_id, v_product.id, v_product.name, (v_item->>'quantity')::INTEGER,
            v_product.unit_price, v_product.cost_price, v_product.tax_rate, v_item_tax,
            v_discount_rate, v_discount, v_item_total
        );

        -- Create stock movement (negative for sales)
        INSERT INTO stock_movements (
            company_id, branch_id, product_id, type, quantity,
            reference_id, reference_type, notes, performed_by
        ) VALUES (
            p_company_id, p_branch_id, v_product.id, 'sale', (v_item->>'quantity')::INTEGER,
            v_sale_id, 'sale', 'Sale ' || v_invoice_number, v_user_id
        );
    END LOOP;

    -- Mark sale as completed if fully paid
    IF p_amount_paid >= v_total_amount THEN
        UPDATE sales SET status = 'completed' WHERE id = v_sale_id;
    END IF;

    -- Update customer balance if credit sale
    IF p_payment_method = 'credit' AND p_customer_id IS NOT NULL THEN
        UPDATE customers
        SET current_balance = current_balance + v_total_amount
        WHERE id = p_customer_id;
    END IF;

    RETURN v_sale_id;
END;
$$;

-- ============================================================
-- FUNCTION: create_purchase_with_items
-- Atomically creates a purchase with items and stock movements
-- ============================================================

CREATE OR REPLACE FUNCTION create_purchase_with_items(
    p_company_id UUID,
    p_branch_id UUID,
    p_supplier_id UUID,
    p_payment_method payment_method,
    p_items JSONB,
    p_amount_paid NUMERIC DEFAULT 0,
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_purchase_id UUID;
    v_purchase_number TEXT;
    v_user_id UUID;
    v_subtotal NUMERIC(12, 2) := 0;
    v_tax_amount NUMERIC(12, 2) := 0;
    v_total_amount NUMERIC(12, 2) := 0;
    v_item JSONB;
    v_product RECORD;
    v_item_tax NUMERIC(12, 2);
    v_item_total NUMERIC(12, 2);
    v_quantity INTEGER;
BEGIN
    v_user_id := auth.uid();

    -- Generate purchase number: PUR-YYYYMMDD-XXXXX
    v_purchase_number := 'PUR-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' ||
        LPAD(
            (SELECT COALESCE(
                (SELECT COUNT(*) + 1 FROM purchases
                 WHERE company_id = p_company_id
                   AND purchase_date = CURRENT_DATE
                   AND deleted_at IS NULL),
                1
            ))::TEXT,
            5, '0'
        );

    -- Calculate totals
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_quantity := (v_item->>'quantity')::INTEGER;

        SELECT id, name, tax_rate
        INTO v_product
        FROM products
        WHERE id = (v_item->>'product_id')::UUID
          AND company_id = p_company_id
          AND deleted_at IS NULL;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
        END IF;

        v_item_tax := ROUND((v_item->>'unit_cost')::NUMERIC * v_quantity * v_product.tax_rate / 100, 2);
        v_item_total := (v_item->>'unit_cost')::NUMERIC * v_quantity + v_item_tax;

        v_subtotal := v_subtotal + ((v_item->>'unit_cost')::NUMERIC * v_quantity);
        v_tax_amount := v_tax_amount + v_item_tax;
    END LOOP;

    v_total_amount := v_subtotal + v_tax_amount;

    -- Insert purchase
    INSERT INTO purchases (
        company_id, branch_id, supplier_id, user_id, purchase_number,
        status, payment_method, subtotal, tax_amount, total_amount,
        amount_paid, notes
    ) VALUES (
        p_company_id, p_branch_id, p_supplier_id, v_user_id, v_purchase_number,
        'draft', p_payment_method, v_subtotal, v_tax_amount, v_total_amount,
        p_amount_paid, p_notes
    ) RETURNING id INTO v_purchase_id;

    -- Insert purchase items
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_quantity := (v_item->>'quantity')::INTEGER;

        SELECT id, name, tax_rate
        INTO v_product
        FROM products
        WHERE id = (v_item->>'product_id')::UUID
          AND company_id = p_company_id
          AND deleted_at IS NULL;

        v_item_tax := ROUND((v_item->>'unit_cost')::NUMERIC * v_quantity * v_product.tax_rate / 100, 2);
        v_item_total := (v_item->>'unit_cost')::NUMERIC * v_quantity + v_item_tax;

        INSERT INTO purchase_items (
            company_id, purchase_id, product_id, product_name,
            quantity, received_qty, unit_cost, tax_rate, tax_amount, total
        ) VALUES (
            p_company_id, v_purchase_id, v_product.id, v_product.name,
            v_quantity, 0, (v_item->>'unit_cost')::NUMERIC, v_product.tax_rate, v_item_tax, v_item_total
        );
    END LOOP;

    RETURN v_purchase_id;
END;
$$;

-- ============================================================
-- FUNCTION: receive_purchase
-- Marks purchase as received and creates stock movements
-- ============================================================

CREATE OR REPLACE FUNCTION receive_purchase(
    p_purchase_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_purchase RECORD;
    v_item RECORD;
BEGIN
    SELECT * INTO v_purchase
    FROM purchases
    WHERE id = p_purchase_id AND deleted_at IS NULL;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Purchase not found: %', p_purchase_id;
    END IF;

    IF v_purchase.status = 'received' THEN
        RAISE EXCEPTION 'Purchase already received';
    END IF;

    -- Update purchase status
    UPDATE purchases
    SET status = 'received', received_at = NOW()
    WHERE id = p_purchase_id;

    -- Create stock movements for each item
    FOR v_item IN
        SELECT pi.*, p.id AS pid
        FROM purchase_items pi
        WHERE pi.purchase_id = p_purchase_id AND pi.deleted_at IS NULL
    LOOP
        -- Update received quantity
        UPDATE purchase_items
        SET received_qty = quantity
        WHERE id = v_item.id;

        -- Create stock movement
        INSERT INTO stock_movements (
            company_id, branch_id, product_id, type, quantity,
            reference_id, reference_type, notes, performed_by
        ) VALUES (
            v_purchase.company_id, v_purchase.branch_id, v_item.product_id, 'purchase', v_item.quantity,
            p_purchase_id, 'purchase', 'Purchase ' || v_purchase.purchase_number, v_purchase.user_id
        );
    END LOOP;
END;
$$;
