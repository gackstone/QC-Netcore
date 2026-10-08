// PayHero M-Pesa integration service
// https://docs.payhero.co.ke/
//
// Quantum POS has ONE PayHero integration at the platform level.
// Each merchant/shop has its own PayHero payment channel (Till, PayBill, Bank).
// Payments are routed through the merchant's configured channel.

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface PayHeroConfig {
  apiUsername: string;
  apiPassword: string;
  baseUrl: string;
  callbackUrl: string;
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
// Internal helpers
// ---------------------------------------------------------------------------

function getConfig(): PayHeroConfig {
  const apiUsername = process.env.PAYHERO_API_USERNAME;
  const apiPassword = process.env.PAYHERO_API_PASSWORD;
  const baseUrl = process.env.PAYHERO_BASE_URL || "https://backend.payhero.co.ke/api/v2";
  const callbackUrl = process.env.PAYHERO_CALLBACK_URL;

  if (!apiUsername || !apiPassword || !callbackUrl) {
    throw new PayHeroError(
      "Missing required PayHero environment variables. Ensure PAYHERO_API_USERNAME, PAYHERO_API_PASSWORD, and PAYHERO_CALLBACK_URL are set.",
      "CONFIG_MISSING"
    );
  }

  return { apiUsername, apiPassword, baseUrl, callbackUrl };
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
// Public API
// ---------------------------------------------------------------------------

/**
 * Initiate an M-Pesa STK Push via PayHero.
 *
 * @param channelId - The merchant's PayHero channel ID
 * @param amount - Transaction amount in KES
 * @param phoneNumber - Customer phone number (any Kenyan format)
 * @param externalReference - Unique reference for this transaction
 * @returns PayHero STK Push response with reference and CheckoutRequestID
 */
export async function initiateStkPush(
  channelId: number,
  amount: number,
  phoneNumber: string,
  externalReference: string
): Promise<PayHeroStkPushResponse> {
  const config = getConfig();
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

  const response = await fetch(`${config.baseUrl}/payments`, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new PayHeroStkPushError(
      `PayHero STK Push failed: HTTP ${response.status} ${response.statusText}`,
      "STK_PUSH_REQUEST_FAILED",
      response.status
    );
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
 *
 * @param reference - The reference returned by PayHero in the STK Push response
 * @returns Transaction status from PayHero
 */
export async function getTransactionStatus(
  reference: string
): Promise<PayHeroTransactionStatus> {
  const config = getConfig();
  const authHeader = getAuthHeader(config);

  const response = await fetch(
    `${config.baseUrl}/transaction-status?reference=${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: authHeader,
      },
    }
  );

  if (!response.ok) {
    throw new PayHeroError(
      `Transaction status query failed: HTTP ${response.status} ${response.statusText}`,
      "TRANSACTION_STATUS_ERROR",
      response.status
    );
  }

  const data: PayHeroTransactionStatus = await response.json();
  return data;
}

/**
 * Validate a PayHero callback payload.
 * Returns normalized callback data.
 */
export function validateCallback(payload: unknown): PayHeroCallbackPayload {
  if (!payload || typeof payload !== "object") {
    throw new PayHeroError("Invalid callback payload", "INVALID_CALLBACK");
  }

  const p = payload as PayHeroCallbackPayload;

  if (!p.response || typeof p.response !== "object") {
    throw new PayHeroError("Invalid callback: missing response", "INVALID_CALLBACK");
  }

  if (!p.response.ExternalReference) {
    throw new PayHeroError("Invalid callback: missing ExternalReference", "INVALID_CALLBACK");
  }

  return p;
}

/**
 * Generate a unique payment reference for a Quantum POS transaction.
 * Format: QPOS-{companyId}-{saleId}-{random}
 */
export function generatePaymentReference(
  companyId: string,
  saleId: string
): string {
  const shortCompany = companyId.slice(0, 8);
  const shortSale = saleId.slice(0, 8);
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `QPOS-${shortCompany}-${shortSale}-${random}`;
}

/**
 * Check if PayHero is configured.
 */
export function isPayHeroConfigured(): boolean {
  return !!(
    process.env.PAYHERO_API_USERNAME &&
    process.env.PAYHERO_API_PASSWORD &&
    process.env.PAYHERO_CALLBACK_URL
  );
}
