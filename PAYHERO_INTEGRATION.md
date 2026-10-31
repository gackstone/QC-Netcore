# PayHero Integration

M-Pesa STK Push payments, service wallet, and channel management through
[PayHero](https://payhero.co.ke) — one connected PayHero account per tenant
(company), with a platform-level fallback credential set.

> PayHero has **no sandbox** — production credentials are required for live
> verification. The legacy Daraja stack (`src/lib/integrations/mpesa.ts`,
> `src/app/api/mpesa/*`) is untouched and still works independently.

---

## 1. Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PAYHERO_API_USERNAME` / `PAYHERO_API_PASSWORD` | Prod (fallback) | Platform-wide fallback credentials used when a company has not connected its own account. Leave blank to force per-tenant credentials only. |
| `PAYHERO_BASE_URL` | No | Default `https://backend.payhero.co.ke/api/v2`. |
| `PAYHERO_CALLBACK_URL` | Prod | Public URL PayHero posts transaction results to. Defaults to `NEXT_PUBLIC_APP_URL + /api/payments/payhero/callback`. |
| `PAYHERO_CREDENTIALS_ENCRYPTION_KEY` | **Yes (prod)** | 64 hex chars (32 bytes) — AES-256-GCM key for tenant credentials at rest. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `PAYHERO_WALLET_LOW_BALANCE_THRESHOLD` | No | KES threshold for the low-balance warning (default `1000`). |

All variables are server-side only (`PAYHERO_*` are never `NEXT_PUBLIC_`).

## 2. Credential storage

- Tenant credentials are encrypted with **AES-256-GCM** in
  `payhero_connections.encrypted_credentials` as
  `base64(iv).base64(authTag).base64(ciphertext)` (12-byte random IV per
  encryption — see `src/lib/payments/credentials.ts`).
- The API password **never** returns to the browser. Only
  `api_username_masked` (e.g. `qu***op`) is ever displayed.
- Resolution order (`resolvePayHeroConfig(companyId)` in
  `src/lib/integrations/payhero.ts`):
  1. Tenant row in `payhero_connections` (`status = connected`) → `source: "tenant"`.
  2. Platform env credentials → `source: "platform"`.
  3. Neither → `PAYHERO_NOT_CONFIGURED` error (routes respond 503 with a clear message).
- **Disconnect** (`DELETE /api/payments/payhero/connection`, owner-only) hard-deletes the
  tenant row and marks all of that tenant's payment channels `disconnected` +
  `is_default = false`. History (transactions, top-ups) is preserved.

## 3. Security model for callbacks

PayHero does **not** publish an HMAC/signature scheme for callbacks, so hardening is:

1. **Strict structural validation** — `validateCallback()` requires
   `ExternalReference`, `CheckoutRequestID`, numeric `ResultCode`, `Status`,
   numeric non-negative `Amount`. Anything else → HTTP 400 + warn log.
2. **CheckoutRequestID match** — the callback's ID must match the stored
   `payment_transactions.checkout_request_id`, otherwise the payload is logged
   and ignored (200 to PayHero, no state change).
3. **Amount reconciliation** — callback `Amount` must equal the transaction
   amount (±0.01), otherwise the transaction is marked failed and the sale is
   **not** finalized.
4. **Reference entropy** — references are `QPOS-{companyId8}-{saleId8}-{random10}`
   (~60 bits random) with a DB unique index as backstop, so callbacks cannot be
   guessed for another sale.
5. **Idempotent finalization** — `finalizePaidMpesaSale()` completes only when the
   sale is still `pending` (CAS update), so duplicate callbacks or callback+status
   polling racing each other are safe. Stock movements are written inside the same
   helper (respecting `products.track_stock`), once.
6. **Rate limits before calling PayHero** — per phone `3/60s`, per company
   `20/60s` on `POST /api/payments/stk-push` (429 + `Retry-After`), because PayHero
   bans after ~10 successive failed pushes for one phone number.

## 4. API surface

### PayHero service (`src/lib/integrations/payhero.ts`)

| Endpoint | Function | Notes |
| --- | --- | --- |
| `GET/POST /api/v2/payment_channels` | `listPaymentChannels` / `registerPaymentChannel` | Register payload is best-effort — see §7. |
| `GET /api/v2/bank_paybills` | `listBankPaybills` | Bank channels. |
| `POST /api/v2/payments` | `initiateStkPush` | Checkout; `payment_channel_id` from the selected channel. |
| `GET /api/v2/transaction-status` | `getTransactionStatus` | Per-tenant credentials, company-scoped. |
| `GET /api/v2/transactions` | `listAccountTransactions` | For fee/usage reporting. |
| `GET /api/v2/wallets?wallet_type=service_wallet` | `getServiceWallet` / `verifyPayHeroCredentials` | Also used to validate credentials on connect. |
| `POST /api/v2/topup` | `topUpWallet` | Service wallet top-up via STK. |
| `GET /api/transaction_fees` *(no auth, different path)* | `getTransactionFeeSchedule` | Fee schedule built from base URL origin. |

All requests use HTTP Basic auth, a 15 s `AbortController` timeout
(504 on timeout, 502 unreachable), **no automatic retries** (idempotency not
guaranteed by PayHero), and map errors to safe user-facing messages
(`mapPayHeroError` / `payHeroErrorResponse` — auth failures never leak details).

### Tenant HTTP routes

| Route | Methods | Purpose / roles |
| --- | --- | --- |
| `/api/payments/payhero/connection` | GET, POST, DELETE | Status, validate & save (AES-encrypted), disconnect (owner only). |
| `/api/payments/payhero/wallet` | GET | Service wallet balance + low-balance flag. |
| `/api/payments/payhero/wallet/topup` | POST, GET | Create top-up (rate-limited 3/60s phone, 10/60s company, duplicate guards); `?id=` polls provider status. Recent history without `id`. |
| `/api/payments/payhero/fees` | GET | Published schedule + confirmed fee totals (never estimates presented as actuals). |
| `/api/payment-channels/register` | POST | Register a channel through PayHero API (may land `pending` approval). |
| `/api/payment-channels/import` | POST | Pull existing channels from PayHero — inserts new, reconnects `disconnected`, updates metadata. |
| `/api/payments/stk-push` | POST | Hardened checkout: sale must be `pending`, amount must match `sale.total_amount`, phone/company rate limits, tenant credentials. |
| `/api/payments/payhero/callback` | POST | PayHero → us (sale + top-up finalization). |
| `/api/payments/[id]/status` | GET | Tenant-scoped polling; returns `{status, receipt}` on completion. |
| `/api/pos/pending-sale` | POST | Cancels an unpaid pending sale (manager+) after a failed/cancelled STK. |

### Database (`supabase/migrations/016_payhero_integration.sql`)

- `payhero_connections` — one row per company (UNIQUE), masked username,
  encrypted credentials, PayHero `account_id`, status `connected|error`,
  `last_verified_at`, `last_error`.
- `wallet_topup_requests` — amount CHECK > 0, masked phone, UNIQUE `reference`
  (`QTOP-...`), `payhero_reference`, `checkout_request_id`, status
  `pending|completed|failed|expired`, `callback_payload`, completion timestamps.
- `payment_transactions` gains `provider_fee` + `fee_currency` (populated **only**
  when PayHero reports actual fees).
- RLS enabled on both new tables with **no policies** (service-role only).
- `auto_update_updated_at()` triggers on both tables.

## 5. User interface

**Settings → Payments** (`src/app/(dashboard)/settings/payments/page.tsx`):

1. **PayHero Account card** — status badge (Connected / Connection Error /
   Platform credentials active / Disconnected), masked username, wallet account,
   last-verified time; Connect / Replace / Disconnect (confirm dialog).
2. **Service Wallet card** — live balance, refresh, low-balance alert,
   Top-Up dialog (amount + phone → STK → poll → credited/failed), recent top-ups.
3. **Channels card** — existing list + **Import from PayHero** + **Connect Payment
   Channel** (dialog: *Register with PayHero* [API] or *I have a Channel ID* [manual];
   channel picker shows Pending approval state).
4. **Fees & Usage card** — confirmed provider fees (only when returned by PayHero)
   + published schedule (reference only).
5. **Transactions card** — STK usage stats (requests / successful / pending / failed /
   collected), status filter, date range, search (reference/phone/receipt), paginated list.

**POS checkout** (`src/components/ui/mpesa-payment-dialog.tsx`):

- Loads connected channels; shows a channel picker only when >1 channel exists.
- `onPaymentSuccess(mpesaReceipt, receipt)` receives the finalized `ReceiptData`
  — the POS renders it directly and **never creates a second sale**.
- On failure/cancel the unpaid pending sale is cancelled server-side
  (`/api/pos/pending-sale`) so a late callback can still reconcile cleanly.

## 6. Testing

```bash
node scripts/test-payhero-credentials.mjs   # AES-256-GCM round-trip, tamper, key errors, masking (14)
node scripts/test-payhero-ratelimit.mjs     # sliding window, key isolation, expiry (11)
node scripts/test-payhero-callback.mjs      # strict callback validation + reference entropy (25)
```

Scripts import TypeScript natively (Node ≥ 23 type stripping) and resolve `@/`
aliases through `scripts/ts-alias-hooks.mjs`.

## 7. Known limitations / verification checklist

PayHero production-only and lightly documented — the following were implemented
as best-effort and should be confirmed with PayHero support or a live run:

- [ ] `POST /api/v2/payment_channels` register payload shape (channel creation may
      require an existing portal-side channel — the UI keeps the **Import** and
      **manual Channel ID** paths as fallbacks).
- [ ] `POST /api/v2/topup` body field names (`amount`, `phone_number`, `reference`).
- [ ] `GET /api/v2/transaction-status` behaviour for top-up references.
- [ ] Callback payload field names match Safaricom-style `response.*` keys
      (validated strictly; mismatches are logged and ignored, never destructive).
- [ ] No callback signature exists — anyone who can reach the public callback URL
      and guess a valid `CheckoutRequestID` + reference + amount could fake a
      result; reference entropy + CheckoutRequestID match + amount reconciliation
      make this impractical, but an IP allow-list from PayHero would close it fully.
- [ ] Rate-limiter state is in-memory (fine for the single-container Coolify
      deploy; move to Redis if horizontally scaled).

## 8. Deployment notes

1. Apply migration `016_payhero_integration.sql` before deploying the code
   (Supabase Studio → SQL, or `supabase db push`).
2. Set `PAYHERO_CREDENTIALS_ENCRYPTION_KEY` in Coolify (server env, not build args).
3. Set `PAYHERO_CALLBACK_URL=https://pos.quantumcode.co.ke/api/payments/payhero/callback`
   (or rely on the `NEXT_PUBLIC_APP_URL` fallback — but remember that
   `NEXT_PUBLIC_*` is baked at build time).
4. Tenant credentials entered in Settings → Payments are validated against the
   service-wallet endpoint before being saved (auth failures are rejected with 400;
   transient failures save with a warning + `error` status to retry).
