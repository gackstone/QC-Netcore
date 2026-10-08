-- M-Pesa transactions tracking table
-- Tracks every STK Push request from initiation through callback

CREATE TABLE mpesa_transactions (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id          UUID NOT NULL REFERENCES companies(id),
    branch_id           UUID NOT NULL REFERENCES branches(id),
    sale_id             UUID REFERENCES sales(id),
    user_id             UUID NOT NULL REFERENCES users(id),

    -- Daraja API identifiers
    merchant_request_id TEXT,
    checkout_request_id TEXT NOT NULL,

    -- Transaction details
    phone_number        TEXT NOT NULL,
    amount              NUMERIC(12, 2) NOT NULL,
    account_reference   TEXT NOT NULL,
    transaction_desc    TEXT,

    -- Status tracking
    status              TEXT NOT NULL DEFAULT 'pending',
    -- pending: STK Push sent, waiting for callback
    -- success: Payment completed (ResultCode = 0)
    -- failed: Payment failed or cancelled by user
    -- timeout: No callback received within timeout window
    -- error: Daraja API error

    result_code         TEXT,
    result_desc         TEXT,
    mpesa_receipt       TEXT,

    -- Raw callback payload for debugging
    callback_payload    JSONB,

    -- Timestamps
    initiated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    callback_received_at TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_mpesa_transactions_company_id ON mpesa_transactions (company_id);
CREATE INDEX idx_mpesa_transactions_sale_id ON mpesa_transactions (sale_id);
CREATE INDEX idx_mpesa_transactions_checkout_request_id ON mpesa_transactions (checkout_request_id);
CREATE INDEX idx_mpesa_transactions_status ON mpesa_transactions (status);

-- Unique constraint: one transaction per checkout request
CREATE UNIQUE INDEX idx_mpesa_transactions_checkout_unique ON mpesa_transactions (checkout_request_id);

-- Updated at trigger
CREATE TRIGGER trg_mpesa_transactions_updated_at
    BEFORE UPDATE ON mpesa_transactions
    FOR EACH ROW
    EXECUTE FUNCTION auto_update_updated_at();

-- RLS
ALTER TABLE mpesa_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view mpesa transactions in their company"
    ON mpesa_transactions FOR SELECT
    USING (company_id = get_user_company_id());

CREATE POLICY "Cashier and above can insert mpesa transactions"
    ON mpesa_transactions FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id()
        AND get_user_role() IN ('owner', 'admin', 'manager', 'cashier')
    );

CREATE POLICY "System can update mpesa transactions"
    ON mpesa_transactions FOR UPDATE
    USING (company_id = get_user_company_id());
