// M-Pesa Daraja API integration stub
// Implements Lipa Na M-Pesa Online (STK Push) flow
// https://developer.safaricom.co.ke/APIs/MpesaExpressSimulate

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface MpesaConfig {
  /** Safaricom-provided consumer key (from Daraja portal) */
  consumerKey: string;
  /** Safaricom-provided consumer secret */
  consumerSecret: string;
  /** Lipa Na M-Pesa Online passkey (from Safaricom) */
  passkey: string;
  /** Organization shortcode (6-digit Paybill or Till number) */
  shortCode: string;
  /** HTTPS callback URL for asynchronous transaction results */
  callbackURL: string;
  /** API environment */
  environment: "production" | "sandbox";
}

// ---------------------------------------------------------------------------
// Types — Daraja API responses
// ---------------------------------------------------------------------------

/** Standard OAuth token response from Daraja. */
export interface MpesaAccessTokenResponse {
  access_token: string;
  expires_in: string;
}

/** STK Push (Lipa Na M-Pesa Online) request body. */
export interface StkPushRequest {
  BusinessShortCode: string;
  Password: string;
  Timestamp: string;
  TransactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline";
  Amount: number;
  PartyA: string;
  PartyB: string;
  PhoneNumber: string;
  CallBackURL: string;
  AccountReference: string;
  TransactionDesc: string;
}

/** Synchronous response returned immediately after an STK Push request. */
export interface StkPushResponse {
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResponseCode: string;
  ResponseDescription: string;
  CustomerMessage: string;
}

/** Callback payload sent by Safaricom to the callback URL. */
export interface StkCallbackResult {
  Body: {
    stkCallback: {
      MerchantRequestID: string;
      CheckoutRequestID: string;
      ResultCode: number;
      ResultDesc: string;
      CallbackMetadata?: {
        Item: Array<{
          Name: string;
          Value: string | number;
        }>;
      };
    };
  };
}

/** Transaction status query request. */
export interface TransactionStatusRequest {
  BusinessShortCode: string;
  Password: string;
  Timestamp: string;
  CheckoutRequestID: string;
}

/** Transaction status query response. */
export interface TransactionStatusResponse {
  ResponseCode: string;
  ResponseDescription: string;
  MerchantRequestID: string;
  CheckoutRequestID: string;
  ResultCode: string;
  ResultDesc: string;
}

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

/** Base error class for all M-Pesa integration errors. */
export class MpesaError extends Error {
  public readonly code: string;
  public readonly statusCode?: number;

  constructor(message: string, code: string, statusCode?: number) {
    super(message);
    this.name = "MpesaError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

/** Thrown when OAuth token retrieval fails. */
export class MpesaAuthError extends MpesaError {
  constructor(message: string, statusCode?: number) {
    super(message, "MPESA_AUTH_ERROR", statusCode);
    this.name = "MpesaAuthError";
  }
}

/** Thrown when an STK Push request fails. */
export class StkPushError extends MpesaError {
  constructor(message: string, code: string = "STK_PUSH_ERROR", statusCode?: number) {
    super(message, code, statusCode);
    this.name = "StkPushError";
  }
}

/** Thrown when a transaction status query fails. */
export class TransactionStatusError extends MpesaError {
  constructor(message: string, statusCode?: number) {
    super(message, "TRANSACTION_STATUS_ERROR", statusCode);
    this.name = "TransactionStatusError";
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const DARAJA_BASE_URL: Record<MpesaConfig["environment"], string> = {
  sandbox: "https://sandbox.safaricom.co.ke",
  production: "https://api.safaricom.co.ke",
};

function getConfig(): MpesaConfig {
  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
  const passkey = process.env.MPESA_PASSKEY;
  const shortCode = process.env.MPESA_SHORT_CODE;
  const callbackURL = process.env.MPESA_CALLBACK_URL;
  const environment = (process.env.MPESA_ENVIRONMENT as MpesaConfig["environment"]) ?? "sandbox";

  if (!consumerKey || !consumerSecret || !passkey || !shortCode || !callbackURL) {
    throw new MpesaError(
      "Missing required M-Pesa environment variables. Ensure MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_PASSKEY, MPESA_SHORT_CODE, and MPESA_CALLBACK_URL are set.",
      "CONFIG_MISSING",
    );
  }

  return { consumerKey, consumerSecret, passkey, shortCode, callbackURL, environment };
}

/** Generate a timestamp string in the format YYYYMMDDHHmmss. */
function generateTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

/** Encode the Daraja password: Base64(ShortCode + Passkey + Timestamp). */
function encodePassword(shortCode: string, passkey: string, timestamp: string): string {
  return Buffer.from(`${shortCode}${passkey}${timestamp}`).toString("base64");
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Format a Kenyan phone number to Safaricom's required 254XXXXXXXXX format.
 *
 * Accepts formats:
 * - 07XXXXXXXX (local)
 * - +254XXXXXXXXX (international with +)
 * - 254XXXXXXXXX (international without +)
 *
 * @throws {MpesaError} if the number cannot be normalised.
 */
export function formatPhoneNumber(phone: string): string {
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

  throw new MpesaError(
    `Invalid phone number format: "${phone}". Expected a valid Kenyan mobile number.`,
    "INVALID_PHONE",
  );
}

/**
 * Retrieve an OAuth access token from the Daraja API.
 *
 * Tokens are valid for 3600 seconds (1 hour). Cache the result
 * and refresh before expiry in production.
 */
export async function getAccessToken(): Promise<MpesaAccessTokenResponse> {
  const config = getConfig();
  const credentials = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString(
    "base64",
  );

  const baseUrl = DARAJA_BASE_URL[config.environment];
  const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${credentials}`,
    },
  });

  if (!response.ok) {
    throw new MpesaAuthError(
      `Failed to obtain M-Pesa access token: HTTP ${response.status} ${response.statusText}`,
      response.status,
    );
  }

  const data: MpesaAccessTokenResponse = await response.json();
  return data;
}

/**
 * Initiate an M-Pesa STK Push (Lipa Na M-Pesa Online) request.
 *
 * This triggers a prompt on the customer's phone to enter their M-Pesa PIN.
 *
 * @param phoneNumber - Customer phone number (any standard Kenyan format).
 * @param amount      - Transaction amount in KES (whole numbers only for STK Push).
 * @param accountRef  - Account / order reference shown in the customer prompt.
 * @param description - Human-readable transaction description.
 * @returns The STK Push response containing CheckoutRequestID for status tracking.
 */
export async function initiateStkPush(
  phoneNumber: string,
  amount: number,
  accountRef: string,
  description: string,
): Promise<StkPushResponse> {
  const config = getConfig();
  const accessToken = await getAccessToken();
  const timestamp = generateTimestamp();
  const password = encodePassword(config.shortCode, config.passkey, timestamp);
  const formattedPhone = formatPhoneNumber(phoneNumber);

  const baseUrl = DARAJA_BASE_URL[config.environment];
  const requestBody: StkPushRequest = {
    BusinessShortCode: config.shortCode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: "CustomerPayBillOnline",
    Amount: Math.round(amount),
    PartyA: formattedPhone,
    PartyB: config.shortCode,
    PhoneNumber: formattedPhone,
    CallBackURL: config.callbackURL,
    AccountReference: accountRef,
    TransactionDesc: description,
  };

  const response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    throw new StkPushError(
      `STK Push request failed: HTTP ${response.status} ${response.statusText}`,
      "STK_PUSH_REQUEST_FAILED",
      response.status,
    );
  }

  const data: StkPushResponse = await response.json();

  if (data.ResponseCode !== "0") {
    throw new StkPushError(
      `STK Push rejected: ${data.ResponseDescription}`,
      "STK_PUSH_REJECTED",
    );
  }

  return data;
}

/**
 * Query the status of a previously initiated STK Push transaction.
 *
 * Use the CheckoutRequestID returned by {@link initiateStkPush}.
 *
 * @param checkoutRequestId - The CheckoutRequestID from the STK Push response.
 * @returns The transaction status including ResultCode and ResultDesc.
 */
export async function checkTransactionStatus(
  checkoutRequestId: string,
): Promise<TransactionStatusResponse> {
  const config = getConfig();
  const accessToken = await getAccessToken();
  const timestamp = generateTimestamp();
  const password = encodePassword(config.shortCode, config.passkey, timestamp);

  const baseUrl = DARAJA_BASE_URL[config.environment];
  const requestBody: TransactionStatusRequest = {
    BusinessShortCode: config.shortCode,
    Password: password,
    Timestamp: timestamp,
    CheckoutRequestID: checkoutRequestId,
  };

  const response = await fetch(`${baseUrl}/mpesa/transactionstatus/v1/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    throw new TransactionStatusError(
      `Transaction status query failed: HTTP ${response.status} ${response.statusText}`,
      response.status,
    );
  }

  const data: TransactionStatusResponse = await response.json();
  return data;
}
