import crypto from "node:crypto"
import { NextResponse } from "next/server"

/**
 * Supported Locales (English default, ready for Kiswahili)
 */
export type Locale = "en" | "sw"

/**
 * Standard Application Error Codes
 */
export type ErrorCode =
  // Network & Connectivity
  | "OFFLINE"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "SERVER_UNAVAILABLE"
  | "UNEXPECTED_ERROR"

  // Authentication & Security
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_ACCOUNT_LOCKED"
  | "AUTH_ACCOUNT_DISABLED"
  | "AUTH_UNAUTHORIZED"
  | "AUTH_FORBIDDEN"
  | "AUTH_CSRF_INVALID"
  | "AUTH_RATE_LIMITED"
  | "AUTH_SESSION_EXPIRED"
  | "AUTH_PASSWORD_WEAK"
  | "AUTH_PASSWORDS_MISMATCH"
  | "AUTH_EMAIL_UNVERIFIED"
  | "AUTH_TOKEN_EXPIRED"
  | "AUTH_TOKEN_INVALID"

  // Registration & Onboarding
  | "SIGNUP_DUPLICATE_EMAIL"
  | "SIGNUP_DUPLICATE_PHONE"
  | "SIGNUP_INVALID_PHONE"
  | "SIGNUP_STORE_NAME_INVALID"
  | "SIGNUP_FAILED"
  | "ONBOARDING_INCOMPLETE"

  // Sales & POS
  | "SALE_CART_EMPTY"
  | "SALE_RECORD_FAILED"
  | "SALE_INSUFFICIENT_STOCK"
  | "SALE_INVALID_AMOUNT"
  | "SALE_VOID_FAILED"
  | "SALE_NOT_FOUND"

  // Products & Inventory
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_SAVE_FAILED"
  | "PRODUCT_DELETE_FAILED"
  | "PRODUCT_DUPLICATE_SKU"
  | "PRODUCT_DUPLICATE_BARCODE"
  | "INVENTORY_ADJUST_FAILED"
  | "INVENTORY_INVALID_QTY"
  | "IMAGE_UPLOAD_FAILED"

  // Customers & Suppliers
  | "CUSTOMER_SAVE_FAILED"
  | "CUSTOMER_DELETE_FAILED"
  | "CUSTOMER_DUPLICATE"
  | "SUPPLIER_SAVE_FAILED"
  | "SUPPLIER_DELETE_FAILED"
  | "SUPPLIER_DUPLICATE"

  // Purchases & Expenses
  | "PURCHASE_SAVE_FAILED"
  | "PURCHASE_UPDATE_FAILED"
  | "PURCHASE_INVALID_ITEMS"
  | "EXPENSE_SAVE_FAILED"
  | "EXPENSE_DELETE_FAILED"
  | "EXPENSE_INVALID_AMOUNT"

  // Branches & Users Management
  | "BRANCH_SAVE_FAILED"
  | "BRANCH_DELETE_FAILED"
  | "BRANCH_LIMIT_REACHED"
  | "USER_SAVE_FAILED"
  | "USER_DELETE_FAILED"
  | "USER_LIMIT_REACHED"
  | "ROLE_SAVE_FAILED"
  | "ROLE_DELETE_SYSTEM"

  // Payments & PayHero STK Push
  | "PAYMENT_STK_SENT"
  | "PAYMENT_WAITING"
  | "PAYMENT_CANCELLED"
  | "PAYMENT_INSUFFICIENT_FUNDS"
  | "PAYMENT_WRONG_PIN"
  | "PAYMENT_TIMEOUT"
  | "PAYMENT_INVALID_PHONE"
  | "PAYMENT_FAILED"
  | "PAYMENT_NOT_CONFIGURED"

  // Subscriptions & Trial
  | "TRIAL_STARTED"
  | "TRIAL_EXPIRING_SOON"
  | "TRIAL_EXPIRED"
  | "SUBSCRIPTION_ACTIVE"
  | "SUBSCRIPTION_REQUIRED"
  | "SUBSCRIPTION_READ_ONLY"

/**
 * Localized Error Message Catalogue
 */
const ERROR_MESSAGES: Record<ErrorCode, { en: string; sw?: string }> = {
  // Network & Connectivity
  OFFLINE: {
    en: "You seem to be offline. Check your internet connection and try again.",
    sw: "Unaonekana hauko mtandaoni. Tafadhali thibitisha intaneti yako kisha ujaribu tena.",
  },
  NETWORK_ERROR: {
    en: "Network connection was interrupted. Please try again.",
    sw: "Muunganisho wa mtandao ulikatizwa. Tafadhali jaribu tena.",
  },
  TIMEOUT: {
    en: "The request took too long to complete. Please try again in a moment.",
    sw: "Ombi limechukua muda mrefu mno. Tafadhali jaribu tena baada ya muda mfupi.",
  },
  SERVER_UNAVAILABLE: {
    en: "Our service is momentarily unavailable. Please retry in a few moments.",
    sw: "Huduma yetu haipatikani kwa sasa. Tafadhali jaribu tena baada ya muda mfupi.",
  },
  UNEXPECTED_ERROR: {
    en: "Something went wrong on our side. Please try again. If it keeps happening, contact support.",
    sw: "Hitilafu imetokea upande wetu. Tafadhali jaribu tena au wasiliana na kitengo cha usaidizi.",
  },

  // Authentication & Security
  AUTH_INVALID_CREDENTIALS: {
    en: "Invalid email or password. Please verify and try again.",
    sw: "Barua pepe au nenosiri si sahihi. Tafadhali hakiki kisha ujaribu tena.",
  },
  AUTH_ACCOUNT_LOCKED: {
    en: "Account is temporarily locked due to repeated failed attempts. Please try again in 15 minutes.",
    sw: "Akaunti imefungwa kwa muda kutokana na majaribio mengi. Jaribu tena baada ya dakika 15.",
  },
  AUTH_ACCOUNT_DISABLED: {
    en: "This account has been deactivated. Please contact your store administrator.",
    sw: "Akaunti hii imezimwa. Tafadhali wasiliana na msimamizi wa duka lako.",
  },
  AUTH_UNAUTHORIZED: {
    en: "Your session has ended. Please sign in to continue.",
    sw: "Muda wa kipindi chako umekwisha. Tafadhali ingia tena kuendelea.",
  },
  AUTH_FORBIDDEN: {
    en: "You do not have permission to perform this action.",
    sw: "Huna ruhusa ya kufanya kitendo hiki.",
  },
  AUTH_CSRF_INVALID: {
    en: "Your security token has expired. Please refresh the page and try again.",
    sw: "Muda wa ulinzi umekwisha. Tafadhali pakia upya ukurasa kisha ujaribu tena.",
  },
  AUTH_RATE_LIMITED: {
    en: "Too many attempts from your network. Please wait a few minutes and try again.",
    sw: "Majaribio yamekuwa mengi kutoka mtandao wako. Subiri dakika chache kisha ujaribu tena.",
  },
  AUTH_SESSION_EXPIRED: {
    en: "Your session has expired. Please log in again.",
    sw: "Kipindi chako kimeisha. Tafadhali ingia tena.",
  },
  AUTH_PASSWORD_WEAK: {
    en: "Choose a stronger password: at least 8 characters with a mix of uppercase, lowercase, and numbers.",
    sw: "Chagua nenosiri thabiti: angalau herufi 8 zikiwa na herufi kubwa, ndogo na nambari.",
  },
  AUTH_PASSWORDS_MISMATCH: {
    en: "Passwords do not match. Please verify both fields.",
    sw: "Nenosiri halilingani. Tafadhali hakiki sehemu zote mbili.",
  },
  AUTH_EMAIL_UNVERIFIED: {
    en: "Please verify your email address to activate your store account.",
    sw: "Tafadhali thibitisha barua pepe yako ili kuwezesha akaunti ya duka.",
  },
  AUTH_TOKEN_EXPIRED: {
    en: "That security link has expired. Please request a new one.",
    sw: "Kiungo hicho kimeisha muda wake. Tafadhali omba kiungo kipya.",
  },
  AUTH_TOKEN_INVALID: {
    en: "That security link is invalid or has already been used.",
    sw: "Kiungo hicho si sahihi au kimeshatumika.",
  },

  // Registration & Onboarding
  SIGNUP_DUPLICATE_EMAIL: {
    en: "We couldn't create your account with these details. If you already have an account, log in or reset your password.",
    sw: "Hatuwezi kufungua akaunti kwa maelezo haya. Kama tayari unayo akaunti, ingia au badilisha nenosiri.",
  },
  SIGNUP_DUPLICATE_PHONE: {
    en: "A store account is already registered with this phone number. Try logging in instead.",
    sw: "Nambari hii ya simu tayari imesajiliwa. Jaribu kuingia badala yake.",
  },
  SIGNUP_INVALID_PHONE: {
    en: "Please enter a valid Safaricom number, for example 0712 345 678 or +254 712 345 678.",
    sw: "Tafadhali ingiza nambari sahihi ya Safaricom, mfano 0712 345 678 au +254 712 345 678.",
  },
  SIGNUP_STORE_NAME_INVALID: {
    en: "Please enter a valid store name (at least 2 characters).",
    sw: "Tafadhali ingiza jina sahihi la duka (angalau herufi 2).",
  },
  SIGNUP_FAILED: {
    en: "We couldn't set up your store account right now. Please try again in a moment.",
    sw: "Hatuwezi kusajili duka lako kwa sasa. Tafadhali jaribu tena baada ya muda mfupi.",
  },
  ONBOARDING_INCOMPLETE: {
    en: "Please complete your store setup to start selling.",
    sw: "Tafadhali kamilisha maandalizi ya duka ili kuanza kuuza.",
  },

  // Sales & POS
  SALE_CART_EMPTY: {
    en: "Your cart is empty. Add at least one product to checkout.",
    sw: "Kikapu chako hakina bidhaa. Ongeza angalau bidhaa moja ili kuuza.",
  },
  SALE_RECORD_FAILED: {
    en: "We couldn't save this sale. Nothing was charged. Please try again.",
    sw: "Haikuwezekana kurekodi mauzo haya. Hakuna kilichokatwa. Jaribu tena.",
  },
  SALE_INSUFFICIENT_STOCK: {
    en: "One or more items in your cart do not have enough stock.",
    sw: "Bidhaa moja au zaidi hazina idadi ya kutosha ghalani.",
  },
  SALE_INVALID_AMOUNT: {
    en: "Payment amount received is less than the total due.",
    sw: "Kiasi kilichopokelewa ni kidogo kuliko jumla inayodaiwa.",
  },
  SALE_VOID_FAILED: {
    en: "We couldn't cancel this sale. Please try again.",
    sw: "Haikuwezekana kubatilisha mauzo haya. Tafadhali jaribu tena.",
  },
  SALE_NOT_FOUND: {
    en: "We couldn't find the requested sale record.",
    sw: "Kumbukumbu ya mauzo haijapatikana.",
  },

  // Products & Inventory
  PRODUCT_NOT_FOUND: {
    en: "Product not found. Please check the barcode or name and try again.",
    sw: "Bidhaa haijapatikana. Hakiki msimbo au jina kisha ujaribu tena.",
  },
  PRODUCT_SAVE_FAILED: {
    en: "We couldn't save this product. Please check the details and try again.",
    sw: "Haikuwezekana kuhifadhi bidhaa hii. Hakiki maelezo kisha ujaribu tena.",
  },
  PRODUCT_DELETE_FAILED: {
    en: "We couldn't remove this product. Please try again.",
    sw: "Haikuwezekana kuondoa bidhaa hii. Tafadhali jaribu tena.",
  },
  PRODUCT_DUPLICATE_SKU: {
    en: "A product with this SKU already exists in your store.",
    sw: "Bidhaa yenye SKU hii tayari ipo dukani mwako.",
  },
  PRODUCT_DUPLICATE_BARCODE: {
    en: "A product with this barcode already exists in your store.",
    sw: "Bidhaa yenye msimbo pau huu tayari ipo dukani mwako.",
  },
  INVENTORY_ADJUST_FAILED: {
    en: "We couldn't update stock levels. Please try again.",
    sw: "Haikuwezekana kurekebisha idadi ya bidhaa. Tafadhali jaribu tena.",
  },
  INVENTORY_INVALID_QTY: {
    en: "Please enter a valid quantity greater than zero.",
    sw: "Tafadhali ingiza idadi sahihi iliyo zaidi ya sufuri.",
  },
  IMAGE_UPLOAD_FAILED: {
    en: "We couldn't upload the image. Please choose an image under 5MB.",
    sw: "Haikuwezekana kupakia picha. Chagua picha isiyozidi ukubwa wa 5MB.",
  },

  // Customers & Suppliers
  CUSTOMER_SAVE_FAILED: {
    en: "We couldn't save the customer details. Please check the phone number and try again.",
    sw: "Haikuwezekana kuhifadhi mteja. Hakiki nambari ya simu kisha ujaribu tena.",
  },
  CUSTOMER_DELETE_FAILED: {
    en: "We couldn't remove this customer. Please try again.",
    sw: "Haikuwezekana kuondoa mteja huyu. Tafadhali jaribu tena.",
  },
  CUSTOMER_DUPLICATE: {
    en: "A customer with this phone number or email already exists.",
    sw: "Mteja mwenye nambari hii ya simu au barua pepe tayari yupo.",
  },
  SUPPLIER_SAVE_FAILED: {
    en: "We couldn't save the supplier details. Please check the information and try again.",
    sw: "Haikuwezekana kuhifadhi msambazaji. Hakiki maelezo kisha ujaribu tena.",
  },
  SUPPLIER_DELETE_FAILED: {
    en: "We couldn't remove this supplier. Please try again.",
    sw: "Haikuwezekana kuondoa msambazaji huyu. Tafadhali jaribu tena.",
  },
  SUPPLIER_DUPLICATE: {
    en: "A supplier with this name or PIN already exists in your store.",
    sw: "Msambazaji mwenye jina hili au PIN tayari yupo dukani mwako.",
  },

  // Purchases & Expenses
  PURCHASE_SAVE_FAILED: {
    en: "We couldn't save this purchase order. Please verify the quantities and try again.",
    sw: "Haikuwezekana kuhifadhi agizo hili la ununuzi. Hakiki idadi kisha ujaribu tena.",
  },
  PURCHASE_UPDATE_FAILED: {
    en: "We couldn't update this purchase order status. Please try again.",
    sw: "Haikuwezekana kusasisha agizo la ununuzi. Tafadhali jaribu tena.",
  },
  PURCHASE_INVALID_ITEMS: {
    en: "Please add at least one product with a valid quantity and unit cost.",
    sw: "Tafadhali ongeza angalau bidhaa moja yenye idadi na gharama sahihi.",
  },
  EXPENSE_SAVE_FAILED: {
    en: "We couldn't record this expense. Please verify the amount and date.",
    sw: "Haikuwezekana kurekodi matumizi haya. Hakiki kiasi na tarehe.",
  },
  EXPENSE_DELETE_FAILED: {
    en: "We couldn't remove this expense record. Please try again.",
    sw: "Haikuwezekana kuondoa rekodi hii ya matumizi. Tafadhali jaribu tena.",
  },
  EXPENSE_INVALID_AMOUNT: {
    en: "Expense amount must be a positive number.",
    sw: "Kiasi cha matumizi lazima kiwe zaidi ya sufuri.",
  },

  // Branches & Users Management
  BRANCH_SAVE_FAILED: {
    en: "We couldn't save this branch. Please check the branch code and name.",
    sw: "Haikuwezekana kuhifadhi tawi hili. Hakiki jina na msimbo wa tawi.",
  },
  BRANCH_DELETE_FAILED: {
    en: "We couldn't deactivate this branch. Cannot deactivate the default main branch.",
    sw: "Haikuwezekana kusimamisha tawi hili. Tawi kuu haliwezi kuzimwa.",
  },
  BRANCH_LIMIT_REACHED: {
    en: "You have reached your plan's branch limit. Upgrade your subscription to add more branches.",
    sw: "Umefikia kikomo cha matawi kwenye mpango wako. Boresha mpango kuongeza matawi zaidi.",
  },
  USER_SAVE_FAILED: {
    en: "We couldn't save this user account. The email may already be in use.",
    sw: "Haikuwezekana kuhifadhi mtumiaji huyu. Barua pepe inaweza kuwa inatumika.",
  },
  USER_DELETE_FAILED: {
    en: "We couldn't remove this user. Please try again.",
    sw: "Haikuwezekana kuondoa mtumiaji huyu. Tafadhali jaribu tena.",
  },
  USER_LIMIT_REACHED: {
    en: "You have reached your plan's staff limit. Upgrade your subscription to add more team members.",
    sw: "Umefikia kikomo cha wafanyakazi kwenye mpango wako. Boresha mpango kuongeza wafanyakazi.",
  },
  ROLE_SAVE_FAILED: {
    en: "We couldn't save this role. Please try again.",
    sw: "Haikuwezekana kuhifadhi wadhifa huu. Tafadhali jaribu tena.",
  },
  ROLE_DELETE_SYSTEM: {
    en: "Built-in system roles (Owner, Manager, Cashier) cannot be deleted.",
    sw: "Wadhifa msingi wa mfumo hauwezi kufutwa.",
  },

  // Payments & PayHero STK Push
  PAYMENT_STK_SENT: {
    en: "We've sent an M-Pesa prompt to your phone. Enter your M-Pesa PIN to complete payment.",
    sw: "Tumetuma ombi la M-Pesa kwenye simu yako. Ingiza PIN yako ya M-Pesa kukamilisha malipo.",
  },
  PAYMENT_WAITING: {
    en: "Waiting for M-Pesa confirmation. This usually takes just a few seconds.",
    sw: "Inasubiri uthibitisho kutoka M-Pesa. Hii huchukua sekunde chache pekee.",
  },
  PAYMENT_CANCELLED: {
    en: "The payment request was cancelled. You can try again whenever you're ready.",
    sw: "Ombi la malipo lilikatizwa. Unaweza kujaribu tena ukiwa tayari.",
  },
  PAYMENT_INSUFFICIENT_FUNDS: {
    en: "Your M-Pesa balance is too low for this payment. Please top up and try again.",
    sw: "Salio lako la M-Pesa halitoshi. Tafadhali ongeza salio kisha ujaribu tena.",
  },
  PAYMENT_WRONG_PIN: {
    en: "An incorrect M-Pesa PIN was entered. Please try again.",
    sw: "PIN ya M-Pesa uliyoingiza si sahihi. Tafadhali jaribu tena.",
  },
  PAYMENT_TIMEOUT: {
    en: "We haven't received your payment yet. If you have already paid, it may take a minute to confirm and your account will update automatically.",
    sw: "Bado hatujapokea malipo yako. Ikiwa umeshalipa, itachukua dakika moja kuthibitika na akaunti itasasishwa kiotomatiki.",
  },
  PAYMENT_INVALID_PHONE: {
    en: "Please enter a valid Safaricom phone number (e.g. 0712 345 678).",
    sw: "Tafadhali ingiza nambari sahihi ya Safaricom (mfano 0712 345 678).",
  },
  PAYMENT_FAILED: {
    en: "The payment could not be completed. Nothing was charged. Please try again.",
    sw: "Malipo hayakukamilika. Hakuna kilichokatwa. Tafadhali jaribu tena.",
  },
  PAYMENT_NOT_CONFIGURED: {
    en: "Payment channel is not configured. Please connect your M-Pesa channel in Settings > Payments.",
    sw: "Mfereji wa malipo haujawekwa. Unganisha M-Pesa yako kwenye Mipangilio > Malipo.",
  },

  // Subscriptions & Trial
  TRIAL_STARTED: {
    en: "Your 30-day free trial has started. Welcome to QC POS!",
    sw: "Muda wako wa majaribio wa siku 30 umeanza. Karibu QC POS!",
  },
  TRIAL_EXPIRING_SOON: {
    en: "Your free trial ends soon. Subscribe with M-Pesa to keep selling without interruption.",
    sw: "Muda wako wa majaribio unakaribia kwisha. Jiunge na M-Pesa kuendelea kuuza bila kukatizwa.",
  },
  TRIAL_EXPIRED: {
    en: "Your free trial has ended. Subscribe with M-Pesa to resume sales. Your store data is safe.",
    sw: "Muda wako wa majaribio umeisha. Jiunge na M-Pesa kuendelea na mauzo. Data zako ziko salama.",
  },
  SUBSCRIPTION_ACTIVE: {
    en: "Your subscription is active. Thank you for running your business on QC POS!",
    sw: "Mpango wako unafanya kazi. Asante kwa kuendesha biashara yako na QC POS!",
  },
  SUBSCRIPTION_REQUIRED: {
    en: "A subscription is required to access this feature. Please visit Settings > Billing to subscribe.",
    sw: "Mpango unahitajika kufikia sehemu hii. Tembelea Mipangilio > Malipo ili kujiunga.",
  },
  SUBSCRIPTION_READ_ONLY: {
    en: "Your account is currently in read-only mode. You can view and export records, but sales are paused until your subscription is renewed.",
    sw: "Akaunti yako iko katika hali ya kusoma tu. Unaweza kuona rekodi zako, lakini mauzo yamesitishwa hadi ulipie mpango.",
  },
}

/**
 * Generate a short, non-sensitive support reference code
 * Format: QC-A1B2C (easy to read out over phone or WhatsApp)
 */
export function generateSupportReference(): string {
  const hex = crypto.randomBytes(3).toString("hex").toUpperCase()
  return `QC-${hex.slice(0, 5)}`
}

/**
 * Get friendly localized copy for an error code
 */
export function getFriendlyErrorMessage(
  code: ErrorCode,
  options?: { locale?: Locale; refCode?: string }
): string {
  const locale = options?.locale || "en"
  const entry = ERROR_MESSAGES[code] || ERROR_MESSAGES.UNEXPECTED_ERROR
  let text = entry[locale] || entry.en

  if (options?.refCode && code === "UNEXPECTED_ERROR") {
    text = `${text} (Reference: ${options.refCode})`
  }

  return text
}

/**
 * Server-Side Technical Error Logger
 * Logs complete stack traces and details server-side only, returning a safe reference code for the user.
 * Redacts any sensitive keys (passwords, tokens, pins, credentials).
 */
export function logTechnicalError(
  context: string,
  error: unknown,
  extra?: Record<string, unknown>
): { refCode: string; message: string } {
  const refCode = generateSupportReference()

  const sanitizedExtra: Record<string, unknown> = {}
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (/pass|token|secret|key|pin|auth|cred/i.test(k)) {
        sanitizedExtra[k] = "[REDACTED]"
      } else {
        sanitizedExtra[k] = v
      }
    }
  }

  let technicalDetails: unknown
  if (error instanceof Error) {
    technicalDetails = {
      name: error.name,
      message: error.message,
      stack: error.stack,
    }
  } else if (typeof error === "object" && error !== null) {
    technicalDetails = error
  } else {
    technicalDetails = String(error)
  }

  console.error(`[SERVER_ERROR] [Ref: ${refCode}] [Context: ${context}]`, {
    timestamp: new Date().toISOString(),
    refCode,
    context,
    details: technicalDetails,
    extra: sanitizedExtra,
  })

  return {
    refCode,
    message: getFriendlyErrorMessage("UNEXPECTED_ERROR", { refCode }),
  }
}

/**
 * API Standard Error Response Builder
 * Never leaks raw exceptions, column names, schema cache messages, or stack traces.
 */
export function createApiErrorResponse(
  code: ErrorCode,
  options?: {
    status?: number
    errorDetails?: unknown
    context?: string
    extra?: Record<string, unknown>
  }
): NextResponse {
  const status = options?.status ?? (code === "UNEXPECTED_ERROR" ? 500 : 400)
  let refCode: string | undefined

  if (options?.errorDetails) {
    const logged = logTechnicalError(
      options.context || "API_ROUTE",
      options.errorDetails,
      options.extra
    )
    refCode = logged.refCode
  }

  const friendlyMessage = getFriendlyErrorMessage(code, { refCode })

  return NextResponse.json(
    {
      ok: false,
      code,
      message: friendlyMessage,
      refCode: refCode || null,
    },
    { status }
  )
}

/**
 * Client-Side Friendly Error Extractor
 * Accepts an unknown error (from fetch response, Error instance, or string) and returns a clean, friendly message.
 */
export function resolveClientErrorMessage(error: unknown, fallbackCode: ErrorCode = "UNEXPECTED_ERROR"): string {
  if (typeof error === "string" && error.trim()) {
    // If string already matches known friendly text, return it
    return error
  }

  if (typeof error === "object" && error !== null) {
    const obj = error as Record<string, unknown>

    // If API returned structured response { code, message }
    if (typeof obj.code === "string" && obj.code in ERROR_MESSAGES) {
      return getFriendlyErrorMessage(obj.code as ErrorCode, {
        refCode: typeof obj.refCode === "string" ? obj.refCode : undefined,
      })
    }

    if (typeof obj.message === "string" && !/column|schema|cache|postgrest|syntax|constraint/i.test(obj.message)) {
      return obj.message
    }
  }

  return getFriendlyErrorMessage(fallbackCode)
}
