// Integration manager — central export and health-check utilities
// for PayHero, M-Pesa (Daraja), and KRA eTIMS integrations.

import { isPayHeroConfigured } from "./payhero";

// ---------------------------------------------------------------------------
// PayHero re-exports
// ---------------------------------------------------------------------------

export {
  type PayHeroConfig,
  type PayHeroStkPushRequest,
  type PayHeroStkPushResponse,
  type PayHeroTransactionStatus,
  type PayHeroCallbackPayload,
  PayHeroError,
  PayHeroAuthError,
  PayHeroStkPushError,
  initiateStkPush as payheroInitiateStkPush,
  getTransactionStatus as payheroGetTransactionStatus,
  validateCallback as payheroValidateCallback,
  generatePaymentReference,
  isPayHeroConfigured,
} from "./payhero";

// ---------------------------------------------------------------------------
// M-Pesa (Daraja) re-exports
// ---------------------------------------------------------------------------

export {
  type MpesaConfig,
  type MpesaAccessTokenResponse,
  type StkPushRequest,
  type StkPushResponse,
  type StkCallbackResult,
  type TransactionStatusRequest,
  type TransactionStatusResponse,
  MpesaError,
  MpesaAuthError,
  StkPushError,
  TransactionStatusError,
  formatPhoneNumber,
  getAccessToken,
  initiateStkPush,
  checkTransactionStatus,
} from "./mpesa";

// ---------------------------------------------------------------------------
// KRA eTIMS re-exports
// ---------------------------------------------------------------------------

export {
  type ETIMSConfig,
  type InvoiceType,
  type PaymentMode,
  type TaxItem,
  type BuyerDetails,
  type SellerDetails,
  type ETIMSRequestHeader,
  type ETIMSInvoicePayload,
  type ETIMSInvoiceResponse,
  type ETIMSDeviceRegistrationRequest,
  type ETIMSDeviceRegistrationResponse,
  type ETIMSStatusQueryRequest,
  type ETIMSStatusQueryResponse,
  ETIMSError,
  DeviceRegistrationError,
  InvoiceSubmissionError,
  StatusQueryError,
  KENYA_VAT_RATE,
  ZERO_RATED_ITEM_CODES,
  calculateVAT,
  buildTaxItem,
  isValidKRAPIN,
  isValidPhone,
  registerDevice,
  submitInvoice,
  checkInvoiceStatus,
  generateControlNumber,
} from "./kra-etims";

// ---------------------------------------------------------------------------
// Integration status
// ---------------------------------------------------------------------------

export type IntegrationName = "payhero" | "mpesa" | "kra-etims";

export type IntegrationHealth = "configured" | "missing_config" | "error";

export interface IntegrationStatus {
  name: IntegrationName;
  health: IntegrationHealth;
  message?: string;
  environment?: string;
}

export function isMpesaConfigured(): boolean {
  const required = [
    process.env.MPESA_CONSUMER_KEY,
    process.env.MPESA_CONSUMER_SECRET,
    process.env.MPESA_PASSKEY,
    process.env.MPESA_SHORT_CODE,
    process.env.MPESA_CALLBACK_URL,
  ];
  return required.every((v) => typeof v === "string" && v.length > 0);
}

export function isETIMSConfigured(): boolean {
  const required = [
    process.env.KRA_SELLER_PIN,
    process.env.KRA_DEVICE_ID,
    process.env.KRA_CSMA_KEY,
  ];
  return required.every((v) => typeof v === "string" && v.length > 0);
}

export function getIntegrationStatuses(): IntegrationStatus[] {
  const statuses: IntegrationStatus[] = [];

  // PayHero
  if (isPayHeroConfigured()) {
    statuses.push({
      name: "payhero",
      health: "configured",
    });
  } else {
    statuses.push({
      name: "payhero",
      health: "missing_config",
      message: "Set PAYHERO_API_USERNAME, PAYHERO_API_PASSWORD, and PAYHERO_CALLBACK_URL.",
    });
  }

  // M-Pesa (Daraja — legacy)
  if (isMpesaConfigured()) {
    statuses.push({
      name: "mpesa",
      health: "configured",
      environment: process.env.MPESA_ENVIRONMENT ?? "sandbox",
    });
  } else {
    statuses.push({
      name: "mpesa",
      health: "missing_config",
      message: "Set MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_PASSKEY, MPESA_SHORT_CODE, and MPESA_CALLBACK_URL.",
    });
  }

  // KRA eTIMS
  if (isETIMSConfigured()) {
    statuses.push({
      name: "kra-etims",
      health: "configured",
      environment: process.env.KRA_ENVIRONMENT ?? "sandbox",
    });
  } else {
    statuses.push({
      name: "kra-etims",
      health: "missing_config",
      message: "Set KRA_SELLER_PIN, KRA_DEVICE_ID, and KRA_CSMA_KEY.",
    });
  }

  return statuses;
}
