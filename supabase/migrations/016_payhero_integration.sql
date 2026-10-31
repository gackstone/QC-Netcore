-- 016_payhero_integration.sql
-- PayHero per-tenant account connections + wallet top-up requests
-- (Companion to 009_payment_channels / 010_payment_transactions)

-- ---------------------------------------------------------------------------
-- 1. Per-tenant PayHero API connections
--    Each merchant stores their own PayHero API credentials, encrypted at
--    rest with AES-256-GCM (PAYHERO_CREDENTIALS_ENCRYPTION_KEY).
--    API-only table: RLS enabled with NO client policies; access happens
--    exclusively through server routes using the service-role key.
-- ---------------------------------------------------------------------------

CREATE TYPE payhero_connection_status AS ENUM ('connected', 'error');

CREATE TABLE payhero_connections (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id              UUID NOT NULL UNIQUE REFERENCES companies(id) ON DELETE CASCADE,

    -- Non-sensitive display info (never the secret itself)
    api_username_masked     TEXT NOT NULL,
    -- AES-256-GCM payload: base64(iv).base64(auth_tag).base64(ciphertext)
    encrypted_credentials   TEXT NOT NULL,

    -- PayHero service wallet account (resolved at connect time via GET /wallets)
    account_id              TEXT,
    currency                TEXT NOT NULL DEFAULT 'KES',

    status                  payhero_connection_status NOT NULL DEFAULT 'connected',
    last_error              TEXT,
    last_verified_at        TIMESTAMPTZ,

    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payhero_connections_company_id ON payhero_connections(company_id);

CREATE TRIGGER trg_payhero_connections_updated_at
    BEFORE UPDATE ON payhero_connections
    FOR EACH ROW
    EXECUTE FUNCTION auto_update_updated_at();

ALTER TABLE payhero_connections ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: deny-all for anon/authenticated roles.

-- ---------------------------------------------------------------------------
-- 2. Wallet top-up requests (M-Pesa STK push to fund the PayHero service wallet)
--    API-only table as well (history shown through authenticated server routes).
-- ---------------------------------------------------------------------------

CREATE TYPE wallet_topup_status AS ENUM ('pending', 'completed', 'failed', 'expired');

CREATE TABLE wallet_topup_requests (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id              UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    user_id                 UUID REFERENCES users(id) ON DELETE SET NULL,

    amount                  NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    -- Masked before storage; full number is sent to PayHero but not persisted here
    phone_number            TEXT NOT NULL,

    -- Our generated reference (QTOP-...) and PayHero's transaction reference
    reference               TEXT NOT NULL,
    payhero_reference       TEXT,
    checkout_request_id     TEXT,

    status                  wallet_topup_status NOT NULL DEFAULT 'pending',
    result_description      TEXT,
    -- Provider callback payload, when PayHero posts one for a top-up reference
    callback_payload        JSONB,
    completed_at            TIMESTAMPTZ,
    failed_at               TIMESTAMPTZ,

    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_wallet_topup_company_id ON wallet_topup_requests(company_id, created_at DESC);
CREATE UNIQUE INDEX idx_wallet_topup_reference ON wallet_topup_requests(reference);
CREATE INDEX idx_wallet_topup_payhero_reference ON wallet_topup_requests(payhero_reference)
    WHERE payhero_reference IS NOT NULL;
CREATE INDEX idx_wallet_topup_checkout_request_id ON wallet_topup_requests(checkout_request_id)
    WHERE checkout_request_id IS NOT NULL;

CREATE TRIGGER trg_wallet_topup_requests_updated_at
    BEFORE UPDATE ON wallet_topup_requests
    FOR EACH ROW
    EXECUTE FUNCTION auto_update_updated_at();

ALTER TABLE wallet_topup_requests ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: deny-all for anon/authenticated roles.

-- ---------------------------------------------------------------------------
-- 3. Provider fee fields on payment transactions
--    Populated ONLY when PayHero actually returns fee/charge data — never
--    estimated (per brief: estimates must not be reported as actual fees).
-- ---------------------------------------------------------------------------

ALTER TABLE payment_transactions
    ADD COLUMN IF NOT EXISTS provider_fee NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS fee_currency TEXT;
