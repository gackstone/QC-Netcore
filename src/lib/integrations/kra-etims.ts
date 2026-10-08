// KRA Electronic Tax Invoice Management System (eTIMS) stub
// Implements TIMS compliance for Kenya
// https://etims.kra.go.ke/

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface ETIMSConfig {
  /** Seller's KRA PIN (11-character format: A123456789B) */
  sellerPIN: string;
  /** Unique device identifier registered with KRA */
  deviceID: string;
  /** CSMA (Cryptographic Security Module Application) key issued by KRA */
  csmaKey: string;
  /** API environment */
  environment: "production" | "sandbox";
  /** Optional: base URL override for custom deployments */
  baseURL?: string;
}

// ---------------------------------------------------------------------------
// Types — Tax & Invoice
// ---------------------------------------------------------------------------

export type InvoiceType = "NORMAL" | "Simplified" | "DebitNote" | "CreditNote";

export type PaymentMode = "Cash" | "Mpesa" | "Card" | "Bank" | "Credit" | "Cheque" | "Other";

export interface TaxItem {
  /** KRA item code (matches KRA goods/services classification) */
  itemCode: string;
  /** Human-readable item description */
  description: string;
  /** Quantity */
  quantity: number;
  /** Unit price in KES (exclusive of VAT) */
  unitPrice: number;
  /** Discount amount in KES (0 if none) */
  discount: number;
  /** Tax rate percentage (e.g. 16 for 16% VAT) */
  taxRate: number;
  /** Supply amount: quantity × unitPrice − discount */
  supplyAmount: number;
  /** VAT amount: supplyAmount × taxRate / 100 */
  taxAmount: number;
  /** Total: supplyAmount + taxAmount */
  totalAmount: number;
}

export interface BuyerDetails {
  /** Buyer's KRA PIN (optional for simplified invoices under KES 1,000,000) */
  buyerPIN?: string;
  /** Buyer business / personal name */
  name: string;
  /** Buyer phone number (254XXXXXXXXX) */
  phoneNumber?: string;
  /** Buyer email */
  email?: string;
}

export interface SellerDetails {
  /** Seller KRA PIN */
  pin: string;
  /** Business name */
  name: string;
  /** Physical address */
  address: string;
  /** City / town */
  city: string;
}

// ---------------------------------------------------------------------------
// Types — KRA API payloads
// ---------------------------------------------------------------------------

/** Header fields for every KRA eTIMS request. */
export interface ETIMSRequestHeader {
  /** Seller KRA PIN */
  sellerPIN: string;
  /** Device serial number registered with KRA */
  deviceID: string;
  /** Request datetime in ISO 8601 format */
  dateTime: string;
  /** CSMA-generated request signature */
  csmaSigned: string;
  /** Sequential request number per device */
  requestCounter: number;
}

/** Invoice submission payload sent to KRA. */
export interface ETIMSInvoicePayload {
  header: ETIMSRequestHeader;
  /** Invoice type */
  invoiceType: InvoiceType;
  /** Unique invoice number (internal, must not repeat) */
  invoiceNumber: string;
  /** Date of supply in YYYY-MM-DD */
  supplyDate: string;
  /** Seller details */
  seller: SellerDetails;
  /** Buyer details */
  buyer: BuyerDetails;
  /** Line items */
  items: TaxItem[];
  /** Sub-total before VAT */
  subTotal: number;
  /** Total VAT amount */
  totalVAT: number;
  /** Grand total including VAT */
  grossTotal: number;
  /** Discount total */
  discountTotal: number;
  /** Payment mode */
  paymentMode: PaymentMode;
  /** Control number (from KRA upon successful submission) */
  controlNumber?: string;
}

/** KRA response to an invoice submission. */
export interface ETIMSInvoiceResponse {
  /** Whether the submission was accepted */
  success: boolean;
  /** KRA-assigned control number */
  controlNumber?: string;
  /** Human-readable message from KRA */
  message: string;
  /** Internal KRA reference ID */
  kraReferenceID?: string;
  /** QR code data (base64 PNG) for the official receipt */
  qrCode?: string;
  /** Timestamp of KRA processing */
  processedAt?: string;
  /** KRA acknowledgement receipt path */
  receiptPath?: string;
}

/** Device registration payload. */
export interface ETIMSDeviceRegistrationRequest {
  sellerPIN: string;
  deviceSerialNo: string;
  deviceName: string;
  /** CSMA key issued by KRA */
  csmaKey: string;
  /** Device model */
  deviceModel: string;
  /** Software version */
  softwareVersion: string;
}

/** Device registration response. */
export interface ETIMSDeviceRegistrationResponse {
  success: boolean;
  message: string;
  deviceID?: string;
  registrationDate?: string;
  expiryDate?: string;
}

/** Invoice status query request. */
export interface ETIMSStatusQueryRequest {
  sellerPIN: string;
  controlNumber: string;
}

/** Invoice status query response. */
export interface ETIMSStatusQueryResponse {
  found: boolean;
  controlNumber: string;
  invoiceNumber?: string;
  invoiceType?: InvoiceType;
  supplyDate?: string;
  grossTotal?: number;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "NOT_FOUND";
  message?: string;
  kraReferenceID?: string;
}

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

/** Base error class for all eTIMS integration errors. */
export class ETIMSError extends Error {
  public readonly code: string;
  public readonly statusCode?: number;

  constructor(message: string, code: string, statusCode?: number) {
    super(message);
    this.name = "ETIMSError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

/** Thrown when device registration fails. */
export class DeviceRegistrationError extends ETIMSError {
  constructor(message: string, statusCode?: number) {
    super(message, "DEVICE_REGISTRATION_ERROR", statusCode);
    this.name = "DeviceRegistrationError";
  }
}

/** Thrown when invoice submission fails. */
export class InvoiceSubmissionError extends ETIMSError {
  constructor(message: string, code: string = "INVOICE_SUBMISSION_ERROR", statusCode?: number) {
    super(message, code, statusCode);
    this.name = "InvoiceSubmissionError";
  }
}

/** Thrown when a status query fails. */
export class StatusQueryError extends ETIMSError {
  constructor(message: string, statusCode?: number) {
    super(message, "STATUS_QUERY_ERROR", statusCode);
    this.name = "StatusQueryError";
  }
}

// ---------------------------------------------------------------------------
// Kenya VAT helpers
// ---------------------------------------------------------------------------

/** Standard VAT rate in Kenya. */
export const KENYA_VAT_RATE = 16;

/** Zero-rated goods/services for Kenya VAT. */
export const ZERO_RATED_ITEM_CODES = ["A0001", "A0002", "A0003", "A0004"];

/**
 * Calculate Kenya VAT for a line item.
 *
 * @param supplyAmount - Amount before VAT (quantity × unitPrice − discount).
 * @param taxRate      - VAT rate as a percentage (default 16).
 * @returns The VAT amount rounded to 2 decimal places.
 */
export function calculateVAT(supplyAmount: number, taxRate: number = KENYA_VAT_RATE): number {
  return Math.round((supplyAmount * taxRate) / 100 * 100) / 100;
}

/**
 * Build a fully calculated TaxItem from raw inputs.
 *
 * @returns A TaxItem with computed supplyAmount, taxAmount, and totalAmount.
 */
export function buildTaxItem(
  itemCode: string,
  description: string,
  quantity: number,
  unitPrice: number,
  discount: number = 0,
  taxRate: number = KENYA_VAT_RATE,
): TaxItem {
  const supplyAmount = Math.round((quantity * unitPrice - discount) * 100) / 100;
  const taxAmount = calculateVAT(supplyAmount, taxRate);
  const totalAmount = Math.round((supplyAmount + taxAmount) * 100) / 100;

  return {
    itemCode,
    description,
    quantity,
    unitPrice,
    discount,
    taxRate,
    supplyAmount,
    taxAmount,
    totalAmount,
  };
}

/**
 * Validate a Kenyan KRA PIN format (A123456789B).
 */
export function isValidKRAPIN(pin: string): boolean {
  return /^[A-Z]\d{9}[A-Z]$/.test(pin);
}

/**
 * Validate a Kenyan phone number format.
 */
export function isValidPhone(phone: string): boolean {
  return /^254\d{9}$/.test(phone.replace(/^0/, "254").replace(/^\+/, ""));
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const ETIMS_BASE_URLS: Record<ETIMSConfig["environment"], string> = {
  sandbox: "https://etims-sandbox.kra.go.ke/api/v1",
  production: "https://etims.kra.go.ke/api/v1",
};

let requestCounter = 0;

function getConfig(): ETIMSConfig {
  const sellerPIN = process.env.KRA_SELLER_PIN;
  const deviceID = process.env.KRA_DEVICE_ID;
  const csmaKey = process.env.KRA_CSMA_KEY;
  const environment = (process.env.KRA_ENVIRONMENT as ETIMSConfig["environment"]) ?? "sandbox";
  const baseURL = process.env.KRA_BASE_URL;

  if (!sellerPIN || !deviceID || !csmaKey) {
    throw new ETIMSError(
      "Missing required KRA eTIMS environment variables. Ensure KRA_SELLER_PIN, KRA_DEVICE_ID, and KRA_CSMA_KEY are set.",
      "CONFIG_MISSING",
    );
  }

  return { sellerPIN, deviceID, csmaKey, environment, baseURL };
}

function getBaseURL(config: ETIMSConfig): string {
  return config.baseURL ?? ETIMS_BASE_URLS[config.environment];
}

/**
 * Generate a CSMA-signed hash for the request header.
 * In production this must use the actual CSMA hardware security module.
 */
function generateCSMASignature(csmaKey: string, payload: string): string {
  // STUB: In production, this delegates to the CSMA signing module.
  // The CSMA key is loaded into a secure element and used to produce
  // an HMAC-SHA256 or RSA signature of the request body.
  const crypto = require("crypto") as typeof import("crypto");
  return crypto.createHmac("sha256", csmaKey).update(payload).digest("base64");
}

function buildHeader(config: ETIMSConfig, payload: string): ETIMSRequestHeader {
  requestCounter += 1;
  return {
    sellerPIN: config.sellerPIN,
    deviceID: config.deviceID,
    dateTime: new Date().toISOString(),
    csmaSigned: generateCSMASignature(config.csmaKey, payload),
    requestCounter,
  };
}

async function post<T>(config: ETIMSConfig, path: string, body: unknown): Promise<T> {
  const url = `${getBaseURL(config)}${path}`;
  const bodyString = JSON.stringify(body);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-KRA-Seller-PIN": config.sellerPIN,
      "X-KRA-Device-ID": config.deviceID,
    },
    body: bodyString,
  });

  if (!response.ok) {
    throw new ETIMSError(
      `KRA eTIMS request failed: HTTP ${response.status} ${response.statusText}`,
      "API_ERROR",
      response.status,
    );
  }

  return response.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Register the POS device with KRA's eTIMS system.
 *
 * Must be completed before submitting any invoices. The device
 * receives a unique deviceID and CSMA certificate upon successful registration.
 *
 * @param deviceName     - Human-readable device name (e.g. "POS Terminal 01").
 * @param deviceModel    - Hardware model identifier.
 * @param softwareVersion - POS software version string.
 * @returns Registration response from KRA.
 */
export async function registerDevice(
  deviceName: string,
  deviceModel: string,
  softwareVersion: string,
): Promise<ETIMSDeviceRegistrationResponse> {
  const config = getConfig();

  const registrationPayload: ETIMSDeviceRegistrationRequest = {
    sellerPIN: config.sellerPIN,
    deviceSerialNo: config.deviceID,
    deviceName,
    csmaKey: config.csmaKey,
    deviceModel,
    softwareVersion,
  };

  const response = await post<ETIMSDeviceRegistrationResponse>(
    config,
    "/device/register",
    registrationPayload,
  );

  if (!response.success) {
    throw new DeviceRegistrationError(
      `Device registration failed: ${response.message}`,
    );
  }

  return response;
}

/**
 * Submit a sales invoice to KRA eTIMS for official control number assignment.
 *
 * The invoice must conform to KRA's TIMS data structure. All amounts
 * must be in KES and VAT must be calculated at 16% (unless zero-rated).
 *
 * @param invoiceData - Complete invoice payload conforming to ETIMSInvoicePayload.
 * @returns KRA response including the assigned control number.
 */
export async function submitInvoice(
  invoiceData: ETIMSInvoicePayload,
): Promise<ETIMSInvoiceResponse> {
  const config = getConfig();

  if (!isValidKRAPIN(invoiceData.seller.pin)) {
    throw new InvoiceSubmissionError(
      "Invalid seller KRA PIN format. Expected format: A123456789B",
      "INVALID_SELLER_PIN",
    );
  }

  if (invoiceData.buyer.buyerPIN && !isValidKRAPIN(invoiceData.buyer.buyerPIN)) {
    throw new InvoiceSubmissionError(
      "Invalid buyer KRA PIN format. Expected format: A123456789B",
      "INVALID_BUYER_PIN",
    );
  }

  // Recalculate totals to ensure consistency with line items
  const calculatedSubTotal = invoiceData.items.reduce((sum, item) => sum + item.supplyAmount, 0);
  const calculatedVAT = invoiceData.items.reduce((sum, item) => sum + item.taxAmount, 0);
  const calculatedGross = invoiceData.items.reduce((sum, item) => sum + item.totalAmount, 0);

  const reconciledPayload: ETIMSInvoicePayload = {
    ...invoiceData,
    subTotal: Math.round(calculatedSubTotal * 100) / 100,
    totalVAT: Math.round(calculatedVAT * 100) / 100,
    grossTotal: Math.round(calculatedGross * 100) / 100,
  };

  const response = await post<ETIMSInvoiceResponse>(config, "/invoice/submit", reconciledPayload);

  if (!response.success) {
    throw new InvoiceSubmissionError(
      `Invoice submission failed: ${response.message}`,
      "SUBMISSION_FAILED",
    );
  }

  return response;
}

/**
 * Check the status of a previously submitted invoice using its control number.
 *
 * @param controlNumber - KRA control number assigned during submission.
 * @returns Current status of the invoice in KRA's system.
 */
export async function checkInvoiceStatus(
  controlNumber: string,
): Promise<ETIMSStatusQueryResponse> {
  const config = getConfig();

  const queryPayload: ETIMSStatusQueryRequest = {
    sellerPIN: config.sellerPIN,
    controlNumber,
  };

  const response = await post<ETIMSStatusQueryResponse>(config, "/invoice/status", queryPayload);

  return response;
}

/**
 * Generate a local control number for internal tracking.
 *
 * Format: KRA-{YYYYMMDD}-{sequential 6-digit number}
 *
 * This is NOT a KRA-assigned control number. Use it for internal
 * reference until the official control number is returned by KRA.
 */
export function generateControlNumber(): string {
  const now = new Date();
  const pad = (n: number, len: number) => n.toString().padStart(len, "0");
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1, 2)}${pad(now.getDate(), 2)}`;
  const seqPart = pad(Math.floor(Math.random() * 999999) + 1, 6);
  return `KRA-${datePart}-${seqPart}`;
}
