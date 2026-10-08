-- Payment channels table
-- Each shop/tenant has its own PayHero payment channel (Till, PayBill, or Bank)
-- Quantum POS has ONE PayHero integration at the platform level
-- Each merchant's payments route through their own registered channel

CREATE TYPE payment_channel_type AS ENUM ('till', 'paybill', 'bank');
CREATE TYPE payment_channel_status AS ENUM ('pending', 'connected', 'disconnected', 'error');

CREATE TABLE payment_channels (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id          UUID NOT NULL REFERENCES companies(id),
    branch_id           UUID REFERENCES branches(id),

    -- Provider info
    provider            TEXT NOT NULL DEFAULT 'payhero',
    channel_type        payment_channel_type NOT NULL,
    payhero_channel_id  INTEGER NOT NULL,

    -- Display / identification
    display_name        TEXT NOT NULL,
    till_number         TEXT,
    paybill_number      TEXT,
    account_reference   TEXT,
    bank_name           TEXT,

    -- Status
    status              payment_channel_status NOT NULL DEFAULT 'pending',
    is_default          BOOLEAN NOT NULL DEFAULT false,

    -- Metadata
    metadata            JSONB DEFAULT '{}',

    -- Timestamps
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_payment_channels_company_id ON payment_channels (company_id);
CREATE INDEX idx_payment_channels_status ON payment_channels (status);

-- Only one default channel per company
CREATE UNIQUE INDEX idx_payment_channels_default
    ON payment_channels (company_id)
    WHERE is_default = true AND status = 'connected';

-- Updated at trigger
CREATE TRIGGER trg_payment_channels_updated_at
    BEFORE UPDATE ON payment_channels
    FOR EACH ROW
    EXECUTE FUNCTION auto_update_updated_at();

-- RLS
ALTER TABLE payment_channels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view payment channels in their company"
    ON payment_channels FOR SELECT
    USING (company_id = get_user_company_id());

CREATE POLICY "Owner and admin can insert payment channels"
    ON payment_channels FOR INSERT
    WITH CHECK (
        company_id = get_user_company_id()
        AND get_user_role() IN ('owner', 'admin')
    );

CREATE POLICY "Owner and admin can update payment channels"
    ON payment_channels FOR UPDATE
    USING (
        company_id = get_user_company_id()
        AND get_user_role() IN ('owner', 'admin')
    );

CREATE POLICY "Owner can delete payment channels"
    ON payment_channels FOR DELETE
    USING (
        company_id = get_user_company_id()
        AND get_user_role() = 'owner'
    );
