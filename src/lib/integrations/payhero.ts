// PayHero M-Pesa integration service
// https://docs.payhero.co.ke/
//
// Credential resolution order (per brief):
//   1. Tenant credentials — payhero_connections table (AES-256-GCM encrypted)
//   2. Platform fallback  — PAYHERO_API_USERNAME / PAYHERO_API_PASSWORD env
//
// All network calls have a 15s timeout and NEVER auto-retry POST /payments
// (re-sending an STK push would hit PayHero's 10-successive-failures ban).

import { getSupabaseAdmin } from "@/lib/supabase/admin"
import { decryptCredentials, CredentialsCryptoError } from "@/lib/payments/credentials"

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface PayHeroConfig {
  apiUsername: string;
  apiPassword: string;
  baseUrl: string;
  callbackUrl: string;
}

export type PayHeroConfigSource = "tenant" | "platform";

export interface ResolvedPayHeroConfig extends PayHeroConfig {
  source: PayHeroConfigSource;
}

const DEFAULT_BASE_URL = "https://backend.payhero.co.ke/api/v2";
const DEFAULT_TIMEOUT_MS = 15_000;

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function buildCallbackUrl(): string | undefined {
  if (process.env.PAYHERO_CALLBACK_URL) return process.env.PAYHERO_CALLBACK_URL;
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return `${trimSlash(process.env.NEXT_PUBLIC_APP_URL)}/api/payments/payhero/callback`;
  }
  return undefined;
}

function getConfig(): PayHeroConfig {
  const apiUsername = process.env.PAYHERO_API_USERNAME;
  const apiPassword = process.env.PAYHERO_API_PASSWORD;
  const baseUrl = trimSlash(process.env.PAYHERO_BASE_URL || DEFAULT_BASE_URL);
  const callbackUrl = buildCallbackUrl();

  if (!apiUsername || !apiPassword || !callbackUrl) {
    throw new PayHeroError(
      "Missing required PayHero environment variables. Ensure PAYHERO_API_USERNAME, PAYHERO_API_PASSWORD, and PAYHERO_CALLBACK_URL (or NEXT_PUBLIC_APP_URL) are set.",
      "CONFIG_MISSING"
    );
  }

  return { apiUsername, apiPassword, baseUrl, callbackUrl };
}

/**
 * Resolve credentials for a company: tenant connection first, platform env fallback.
 * Throws PayHeroError with code CONFIG_MISSING / CONNECTION_* when unusable.
 */
export async function resolvePayHeroConfig(companyId?: string): Promise<ResolvedPayHeroConfig> {
  if (companyId) {
    let connection: { encrypted_credentials: string; status: string } | null = null;
    try {
      const admin = getSupabaseAdmin();
      const { data, error } = await admin
        .from("payhero_connections")
        .select("encrypted_credentials, status")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      connection = data;
    } catch (err) {
      console.error("PayHero connection lookup failed:", err);
      throw new PayHeroError(
        "Unable to load your PayHero connection. Please try again.",
        "CONNECTION_LOOKUP_FAILED",
        502
      );
    }

    if (connection) {
      if (connection.status !== "connected") {
        throw new PayHeroError(
          "Your PayHero connection has an error. Reconnect your account in Settings > Payments.",
          "CONNECTION_ERROR",
          502
        );
      }
      let credentials: { apiUsername: string; apiPassword: string };
      try {
        credentials = decryptCredentials(connection.encrypted_credentials);
      } catch (err) {
        if (err instanceof CredentialsCryptoError) {
          throw new PayHeroError(err.message, "CONNECTION_DECRYPT_ERROR", 502);
        }
        throw new PayHeroError(
          "Unable to read your PayHero credentials. Reconnect your account in Settings > Payments.",
          "CONNECTION_DECRYPT_ERROR",
          502
        );
      }
      const callbackUrl = buildCallbackUrl();
      if (!callbackUrl) {
        throw new PayHeroError(
          "Missing PAYHERO_CALLBACK_URL / NEXT_PUBLIC_APP_URL environment variable.",
          "CONFIG_MISSING"
        );
      }
      return { ...credentials, baseUrl: trimSlash(process.env.PAYHERO_BASE_URL || DEFAULT_BASE_URL), callbackUrl, source: "tenant" };
    }
  }

  const config = getConfig();
  return { ...config, source: "platform" };
}

function getAuthHeader(config: PayHeroConfig): string {
  const credentials = Buffer.from(`${config.apiUsername}:${config.apiPassword}`).toString("base64");
  return `Basic ${credentials}`;
}

function normalizePhoneNumber(phone: string): string {
  const cleaned = phone.replace(/[\s\-()]/g, "");

  if (/^254\d{9}$/.test(cleaned)) {
    return cleaned;
  }

  if (/^\+?254\d{9}$/.test(cleaned)) {
    return cleaned.replace(/^\+/, "");
  }

  if (/^0\d{9}$/.test(cleaned)) {
    return `254${cleaned.slice(1)}`;
  }

  throw new PayHeroError(
    `Invalid phone number format: "${phone}". Expected a valid Kenyan mobile number.`,
    "INVALID_PHONE"
  );
}

// ---------------------------------------------------------------------------
// Types — PayHero API responses
// ---------------------------------------------------------------------------

export interface PayHeroStkPushRequest {
  amount: number;
  phone_number: string;
  channel_id: number;
  provider: "m-pesa" | "sasapay";
  external_reference: string;
  callback_url: string;
}

export interface PayHeroStkPushResponse {
  success: boolean;
  status: string;
  reference: string;
  CheckoutRequestID: string;
}

export interface PayHeroTransactionStatus {
  transaction_date: string;
  provider: string;
  success: boolean;
  merchant: string;
  payment_reference: string;
  third_party_reference: string;
  status: string;
  reference: string;
  CheckoutRequestID: string;
  provider_reference: string;
}

export interface PayHeroCallbackPayload {
  forward_url: string;
  response: {
    Amount: number;
    CheckoutRequestID: string;
    ExternalReference: string;
    MerchantRequestID: string;
    MpesaReceiptNumber: string;
    Phone: string;
    ResultCode: number;
    ResultDesc: string;
    Status: string;
  };
  status: boolean;
}

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

export class PayHeroError extends Error {
  public readonly code: string;
  public readonly statusCode?: number;

  constructor(message: string, code: string, statusCode?: number) {
    super(message);
    this.name = "PayHeroError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class PayHeroAuthError extends PayHeroError {
  constructor(message: string, statusCode?: number) {
    super(message, "PAYHERO_AUTH_ERROR", statusCode);
    this.name = "PayHeroAuthError";
  }
}

export class PayHeroStkPushError extends PayHeroError {
  constructor(message: string, code: string = "STK_PUSH_ERROR", statusCode?: number) {
    super(message, code, statusCode);
    this.name = "PayHeroStkPushError";
  }
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

async function payheroFetch(
  config: PayHeroConfig,
  path: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${config.baseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new PayHeroError(
        "PayHero took too long to respond. Please try again.",
        "PAYHERO_TIMEOUT",
        504
      );
    }
    throw new PayHeroError(
      "Could not reach PayHero. Please try again shortly.",
      "PAYHERO_UNREACHABLE",
      502
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { data: parsed };
  } catch {
    return { raw: text };
  }
}

function extractMessage(body: unknown): string {
  if (!body) return "";
  const record =
    typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  const candidate =
    record?.message ??
    record?.status ??
    record?.error ??
    record?.detail ??
    record?.raw ??
    (typeof body === "string" ? body : undefined);
  if (typeof candidate === "string") return candidate.slice(0, 300);
  return "";
}

function httpError(response: Response, body: unknown, operation: string): PayHeroError {
  const detail = extractMessage(body);
  if (response.status === 401 || response.status === 403) {
    return new PayHeroAuthError(
      `PayHero rejected the API credentials${detail ? `: ${detail}` : ""}`,
      response.status
    );
  }
  return new PayHeroError(
    `PayHero ${operation} failed (HTTP ${response.status})${detail ? `: ${detail}` : ""}`,
    "PAYHERO_HTTP_ERROR",
    response.status
  );
}

function pickArray(data: unknown, keys: string[]): unknown[] {
  if (Array.isArray(data)) return data;
  const record = data as Record<string, unknown> | null | undefined;
  for (const key of keys) {
    const value = record?.[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

/** Drill into {wallets:[..]} / {data:{..}} style envelopes to a record. */
function firstEntry(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) return firstEntry(value[0]);
  if (value && typeof value === "object") return value as Record<string, unknown>;
  return null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public API — payments
// ---------------------------------------------------------------------------

/**
 * Initiate an M-Pesa STK Push via PayHero.
 * NEVER retried automatically — caller decides.
 */
export async function initiateStkPush(
  channelId: number,
  amount: number,
  phoneNumber: string,
  externalReference: string,
  companyId?: string
): Promise<PayHeroStkPushResponse> {
  const config = await resolvePayHeroConfig(companyId);
  const authHeader = getAuthHeader(config);
  const formattedPhone = normalizePhoneNumber(phoneNumber);

  const requestBody: PayHeroStkPushRequest = {
    amount: Math.round(amount),
    phone_number: formattedPhone,
    channel_id: channelId,
    provider: "m-pesa",
    external_reference: externalReference,
    callback_url: config.callbackUrl,
  };

  const response = await payheroFetch(config, "/payments", {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const body = await readJson(response);
    throw httpError(response, body, "STK Push");
  }

  const data: PayHeroStkPushResponse = await response.json();

  if (!data.success) {
    throw new PayHeroStkPushError(
      `PayHero STK Push rejected: ${data.status}`,
      "STK_PUSH_REJECTED"
    );
  }

  return data;
}

/**
 * Query the status of a PayHero transaction.
 */
export async function getTransactionStatus(
  reference: string,
  companyId?: string
): Promise<PayHeroTransactionStatus> {
  const config = await resolvePayHeroConfig(companyId);

  const response = await payheroFetch(
    config,
    `/transaction-status?reference=${encodeURIComponent(reference)}`,
    { headers: { Authorization: getAuthHeader(config) } }
  );

  if (!response.ok) {
    const body = await readJson(response);
    throw httpError(response, body, "transaction status query");
  }

  const data: PayHeroTransactionStatus = await response.json();
  return data;
}

// ---------------------------------------------------------------------------
// Public API — payment channels
// ---------------------------------------------------------------------------

export interface PayHeroChannelInfo {
  id: number;
  name: string;
  channelType: "till" | "paybill" | "bank";
  raw: Record<string, unknown>;
}

function normalizeChannelType(candidate: unknown, hint: string): "till" | "paybill" | "bank" {
  const text = `${typeof candidate === "string" ? candidate : ""} ${hint}`.toLowerCase();
  if (text.includes("till")) return "till";
  if (text.includes("bank") || text.includes("bank_paybill")) return "bank";
  return "paybill";
}

function mapChannel(raw: unknown): PayHeroChannelInfo | null {
  const record = (
    raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}
  ) as Record<string, unknown>;
  const id = record.id ?? record.channel_id ?? record.payhero_channel_id;
  if (id === undefined || id === null || id === "") return null;
  const numericId = Number(id);
  if (!Number.isFinite(numericId)) return null;

  const name = record.channel_name ?? record.name ?? record.display_name ?? `Channel ${numericId}`;
  const tillNumber = record.till_number ?? record.till ?? record.buy_goods ?? "";
  const paybillNumber = record.paybill_number ?? record.paybill ?? record.pay_bill ?? "";
  const bankName = record.bank_name ?? record.bank ?? "";
  const hint = `${String(tillNumber)} ${String(paybillNumber)} ${String(bankName)}`;

  return {
    id: numericId,
    name: String(name),
    channelType: normalizeChannelType(record.channel_type ?? record.type, hint),
    raw: record,
  };
}

/** List payment channels registered on the PayHero account. */
export async function listPaymentChannels(companyId?: string): Promise<PayHeroChannelInfo[]> {
  const config = await resolvePayHeroConfig(companyId);
  const response = await payheroFetch(config, "/payment_channels", {
    headers: { Authorization: getAuthHeader(config) },
  });
  if (!response.ok) {
    const body = await readJson(response);
    throw httpError(response, body, "listing payment channels");
  }
  const data = await readJson(response);
  return pickArray(data, ["channels", "data", "results", "payment_channels"])
    .map(mapChannel)
    .filter((c): c is PayHeroChannelInfo => c !== null);
}

export interface RegisterChannelParams {
  channelType: "till" | "paybill" | "bank";
  displayName: string;
  tillNumber?: string | null;
  paybillNumber?: string | null;
  accountReference?: string | null;
  bankName?: string | null;
}

/**
 * Register a new payment channel on the PayHero account.
 * NOTE: PayHero's register payload is best-effort per docs; if PayHero
 * rejects it, the UI falls back to Import / manual Channel ID entry.
 */
export async function registerPaymentChannel(
  params: RegisterChannelParams,
  companyId?: string
): Promise<{ channelId: number; raw: Record<string, unknown> }> {
  const config = await resolvePayHeroConfig(companyId);
  const response = await payheroFetch(config, "/payment_channels", {
    method: "POST",
    headers: {
      Authorization: getAuthHeader(config),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      channel_name: params.displayName,
      channel_type: params.channelType.toUpperCase(),
      ...(params.tillNumber ? { till_number: params.tillNumber } : {}),
      ...(params.paybillNumber ? { paybill_number: params.paybillNumber } : {}),
      ...(params.accountReference ? { account_number: params.accountReference } : {}),
      ...(params.bankName ? { bank_name: params.bankName } : {}),
    }),
  });
  const body = await readJson(response);
  if (!response.ok) throw httpError(response, body, "registering payment channel");

  const rawId = body?.id ?? body?.channel_id ?? body?.payhero_channel_id;
  const channelId = Number(rawId);
  if (!Number.isFinite(channelId)) {
    throw new PayHeroError(
      "PayHero accepted the request but returned no channel ID. Use Import Channels or enter the Channel ID manually.",
      "REGISTER_NO_CHANNEL_ID",
      502
    );
  }
  return { channelId, raw: body };
}

/** List bank paybills available for registration (PayHero directory). */
export async function listBankPaybills(companyId?: string): Promise<unknown[]> {
  const config = await resolvePayHeroConfig(companyId);
  const response = await payheroFetch(config, "/bank_paybills", {
    headers: { Authorization: getAuthHeader(config) },
  });
  if (!response.ok) {
    const body = await readJson(response);
    throw httpError(response, body, "listing bank paybills");
  }
  const data = await readJson(response);
  return pickArray(data, ["bank_paybills", "data", "results"]);
}

// ---------------------------------------------------------------------------
// Public API — service wallet
// ---------------------------------------------------------------------------

export interface PayHeroWallet {
  accountId: string | null;
  currency: string;
  balance: number | null;
  raw: unknown;
}

/** Fetch the service wallet with an explicit config (used for verification). */
async function fetchServiceWalletRequest(config: PayHeroConfig): Promise<PayHeroWallet> {
  const response = await payheroFetch(
    config,
    "/wallets?wallet_type=service_wallet",
    { headers: { Authorization: getAuthHeader(config) } }
  );
  if (!response.ok) {
    const body = await readJson(response);
    throw httpError(response, body, "fetching service wallet");
  }
  const data = await readJson(response);
  const entry = firstEntry(data.wallets) ?? firstEntry(data.wallet) ?? firstEntry(data.data) ?? data;

  const accountId =
    entry.account_id ?? entry.accountId ?? entry.account ?? entry.id ?? null;
  const currency = entry.currency ?? entry.currency_code ?? "KES";
  const balance =
    toNumber(entry.balance) ??
    toNumber(entry.available_balance) ??
    toNumber(entry.account_balance) ??
    toNumber(entry.amount);

  return {
    accountId: accountId !== null && accountId !== undefined ? String(accountId) : null,
    currency: String(currency),
    balance,
    raw: data,
  };
}

/**
 * Validate user-supplied credentials against PayHero (GET /wallets).
 * Throws PayHeroAuthError on 401/403; other failures propagate so the caller
 * can distinguish "rejected" from "could not verify right now".
 */
export async function verifyPayHeroCredentials(
  apiUsername: string,
  apiPassword: string
): Promise<PayHeroWallet> {
  const baseUrl = trimSlash(process.env.PAYHERO_BASE_URL || DEFAULT_BASE_URL);
  return fetchServiceWalletRequest({ apiUsername, apiPassword, baseUrl, callbackUrl: "" });
}

/** Fetch the tenant's PayHero service wallet (wallet_type=service_wallet). */
export async function getServiceWallet(companyId?: string): Promise<PayHeroWallet> {
  const config = await resolvePayHeroConfig(companyId);
  return fetchServiceWalletRequest(config);
}

export interface PayHeroTopupResponse {
  reference: string | null;
  checkoutRequestId: string | null;
  status: string | null;
  raw: Record<string, unknown>;
}

/**
 * Initiate an M-Pesa top-up of the PayHero service wallet.
 * The wallet is credited after the customer completes the STK push.
 */
export async function topUpWallet(
  params: { amount: number; phoneNumber: string; reference: string },
  companyId?: string
): Promise<PayHeroTopupResponse> {
  const config = await resolvePayHeroConfig(companyId);
  const formattedPhone = normalizePhoneNumber(params.phoneNumber);

  const response = await payheroFetch(
    config,
    "/topup",
    {
      method: "POST",
      headers: {
        Authorization: getAuthHeader(config),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(params.amount),
        phone_number: formattedPhone,
        reference: params.reference,
      }),
    },
    20_000
  );
  const body = await readJson(response);
  if (!response.ok) throw httpError(response, body, "wallet top-up");

  const reference =
    body?.reference ?? body?.payhero_reference ?? body?.transaction_reference ?? null;
  const checkoutRequestId =
    body?.CheckoutRequestID ?? body?.checkout_request_id ?? body?.CheckoutRequestId ?? null;

  return {
    reference: reference !== null && reference !== undefined ? String(reference) : null,
    checkoutRequestId:
      checkoutRequestId !== null && checkoutRequestId !== undefined
        ? String(checkoutRequestId)
        : null,
    status: typeof body.status === "string" ? body.status : null,
    raw: body,
  };
}

/** List recent transactions on the PayHero account (usage / reconciliation). */
export async function listAccountTransactions(
  companyId?: string,
  options: { limit?: number; page?: number } = {}
): Promise<unknown[]> {
  const config = await resolvePayHeroConfig(companyId);
  const params = new URLSearchParams();
  if (options.limit) params.set("limit", String(options.limit));
  if (options.page) params.set("page", String(options.page));
  const query = params.toString();
  const response = await payheroFetch(
    config,
    `/transactions${query ? `?${query}` : ""}`,
    { headers: { Authorization: getAuthHeader(config) } }
  );
  if (!response.ok) {
    const body = await readJson(response);
    throw httpError(response, body, "listing transactions");
  }
  const data = await readJson(response);
  return pickArray(data, ["transactions", "data", "results"]);
}

// ---------------------------------------------------------------------------
// Public API — fee schedule (unauthenticated, different path than /api/v2)
// ---------------------------------------------------------------------------

export interface FeeTier {
  description: string;
  percentage: number | null;
  fixed: number | null;
}

export interface FeeSchedule {
  tiers: FeeTier[];
  fetchedAt: string;
  raw: unknown;
}

function mapFeeTier(raw: unknown): FeeTier | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const description =
    record.description ?? record.name ?? record.transaction_type ?? record.type ?? record.label;
  if (!description) return null;
  return {
    description: String(description),
    percentage: toNumber(record.percentage ?? record.rate ?? record.percent),
    fixed: toNumber(record.fixed ?? record.charge ?? record.fee ?? record.fixed_charge ?? record.amount),
  };
}

/** Fetch PayHero's published transaction fee schedule (GET, no auth). */
export async function getTransactionFeeSchedule(): Promise<FeeSchedule> {
  const baseUrl = trimSlash(process.env.PAYHERO_BASE_URL || DEFAULT_BASE_URL);
  let origin: string;
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    throw new PayHeroError("Invalid PayHero base URL", "CONFIG_MISSING");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let response: Response;
  try {
    response = await fetch(`${origin}/api/transaction_fees`, {
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new PayHeroError("Fee schedule request timed out", "PAYHERO_TIMEOUT", 504);
    }
    throw new PayHeroError("Could not reach PayHero for the fee schedule", "PAYHERO_UNREACHABLE", 502);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new PayHeroError(`Fee schedule request failed (HTTP ${response.status})`, "PAYHERO_HTTP_ERROR", response.status);
  }

  const data = await readJson(response);
  const list = pickArray(data, ["fees", "tiers", "data", "results"]);
  return {
    tiers: list.map(mapFeeTier).filter((t): t is FeeTier => t !== null),
    fetchedAt: new Date().toISOString(),
    raw: data,
  };
}

// ---------------------------------------------------------------------------
// Callback validation (strict — first line of defense, no signature exists)
// ---------------------------------------------------------------------------

function invalid(reason: string): PayHeroError {
  return new PayHeroError(`Invalid callback: ${reason}`, "INVALID_CALLBACK");
}

/**
 * Strictly validate a PayHero callback payload.
 * PayHero does NOT publish a callback signature mechanism, so we verify:
 *  - structural completeness of every critical field, and
 *  - (in the route) CheckoutRequestID match against the stored transaction.
 * Strong reference entropy + amount reconciliation are handled by callers.
 */
export function validateCallback(payload: unknown): PayHeroCallbackPayload {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw invalid("payload must be an object");
  }

  const p = payload as Record<string, unknown>;

  if (!p.response || typeof p.response !== "object" || Array.isArray(p.response)) {
    throw invalid("missing response object");
  }

  const r = p.response as Record<string, unknown>;

  if (typeof r.ExternalReference !== "string" || !r.ExternalReference.trim()) {
    throw invalid("missing ExternalReference");
  }
  if (typeof r.CheckoutRequestID !== "string" || !r.CheckoutRequestID.trim()) {
    throw invalid("missing CheckoutRequestID");
  }
  if (typeof r.ResultCode !== "number" || !Number.isFinite(r.ResultCode)) {
    throw invalid("missing or invalid ResultCode");
  }
  if (typeof r.Status !== "string" || !r.Status.trim()) {
    throw invalid("missing Status");
  }
  if (typeof r.Amount !== "number" || !Number.isFinite(r.Amount) || r.Amount < 0) {
    throw invalid("missing or invalid Amount");
  }
  if (r.MerchantRequestID !== undefined && r.MerchantRequestID !== null && typeof r.MerchantRequestID !== "string") {
    throw invalid("invalid MerchantRequestID");
  }
  if (r.MpesaReceiptNumber !== undefined && r.MpesaReceiptNumber !== null && typeof r.MpesaReceiptNumber !== "string") {
    throw invalid("invalid MpesaReceiptNumber");
  }

  return p as unknown as PayHeroCallbackPayload;
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

/**
 * Generate a unique payment reference for a Quantum POS transaction.
 * Format: QPOS-{companyId8}-{saleId8}-{random10}
 * (Random suffix gives ~60 bits of entropy; DB unique index is the backstop.)
 */
export function generatePaymentReference(companyId: string, saleId: string): string {
  const shortCompany = companyId.slice(0, 8);
  const shortSale = saleId.slice(0, 8);
  const random = Math.random().toString(36).substring(2, 12).toUpperCase();
  return `QPOS-${shortCompany}-${shortSale}-${random}`;
}

/** Generate a unique reference for a wallet top-up request. */
export function generateTopupReference(companyId: string): string {
  const random = Math.random().toString(36).substring(2, 12).toUpperCase();
  return `QTOP-${companyId.slice(0, 8)}-${random}`;
}

/**
 * Check if PayHero platform credentials are configured.
 */
export function isPayHeroConfigured(): boolean {
  return !!(
    process.env.PAYHERO_API_USERNAME &&
    process.env.PAYHERO_API_PASSWORD &&
    buildCallbackUrl()
  );
}
