-- Payment transactions table
-- Tracks every PayHero payment from initiation through completion
-- Replaces the earlier mpesa_transactions table with a more general structure

CREATE TYPE payment_transaction_status AS ENUM (
    'pending',
    'processing',
    'completed',
    'failed',
    'cancelled',
    'expired',
    'reversed'
);

CREATE TABLE payment_transactions (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id              UUID NOT NULL REFERENCES companies(id),
    branch_id               UUID NOT NULL REFERENCES branches(id),
    sale_id                 UUID REFERENCES sales(id),
    payment_channel_id      UUID NOT NULL REFERENCES payment_channels(id),
    user_id                 UUID NOT NULL REFERENCES users(id),

    -- Provider details
    provider                TEXT NOT NULL DEFAULT 'payhero',
    provider_transaction_id TEXT,
    external_reference      TEXT NOT NULL,
    checkout_request_id     TEXT,
    merchant_request_id     TEXT,

    -- Transaction details
    phone_number            TEXT NOT NULL,
    amount                  NUMERIC(12, 2) NOT NULL,
    currency                TEXT NOT NULL DEFAULT 'KES',

    -- Status
    status                  payment_transaction_status NOT NULL DEFAULT 'pending',
    result_code             TEXT,
    result_description      TEXT,
    mpesa_receipt           TEXT,

    -- Raw callback payload for debugging
    callback_payload        JSONB,

    -- Timestamps
    initiated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at            TIMESTAMPTZ,
    failed_at               TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_payment_transactions_company_id ON payment_transactions (company_id);
CREATE INDEX idx_payment_transactions_sale_id ON payment_transactions (sale_id);
CREATE INDEX idx_payment_transactions_payment_channel_id ON payment_transactions (payment_channel_id);
CREATE INDEX idx_payment_transactions_external_reference ON payment_transactions (external_reference);
CREATE INDEX idx_payment_transactions_checkout_request_id ON payment_transactions (checkout_request_id);
CREATE INDEX idx_payment_transactions_status ON payment_transactions (status);

-- Unique constraints for idempotency
CREATE UNIQUE INDEX idx_payment_transactions_external_ref_unique
    ON payment_transactions (external_reference);

-- Updated at trigger
CREATE TRIGGER trg_payment_transactions_updated_at
    BEFORE UPDATE ON payment_transactions
    FOR EACH ROW
    EXECUTE FUNCTION auto_update_updated_at();

-- RLS
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view payment transactions in their company"
    ON payment_transactions FOR SELECT
    USING (company_id = get_user_company_id());

CREATE POLICY "Cashier and above can insert payment transactions"
    ON payment_transactions FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id()
        AND get_user_role() IN ('owner', 'admin', 'manager', 'cashier')
    );

CREATE POLICY "System can update payment transactions"
    ON payment_transactions FOR UPDATE
    USING (company_id = get_user_company_id());
