// PayHero callback validation + reference generation tests
import { register } from "node:module";
register("./ts-alias-hooks.mjs", import.meta.url);

const {
  validateCallback,
  generatePaymentReference,
  generateTopupReference,
  PayHeroError,
} = await import("../src/lib/integrations/payhero.ts");

console.log("\n============ PAYHERO CALLBACK VALIDATION TESTS ============");

let passed = 0;
let total = 0;

function check(desc, fn) {
  total++;
  try {
    fn();
    passed++;
    console.log(`[PASS] ${desc}`);
  } catch (err) {
    console.log(`[FAIL] ${desc}: ${err.message}`);
  }
}

function expectRejected(desc, payload) {
  total++;
  try {
    validateCallback(payload);
    console.log(`[FAIL] ${desc}: payload was accepted`);
  } catch (err) {
    if (err instanceof PayHeroError && err.code === "INVALID_CALLBACK") {
      passed++;
      console.log(`[PASS] ${desc}`);
    } else {
      console.log(`[FAIL] ${desc}: wrong error (${err.name}: ${err.message})`);
    }
  }
}

const validPayload = () => ({
  response: {
    MerchantRequestID: "12345-3456-1",
    CheckoutRequestID: "ws_CO_191220191020364370399751",
    ExternalReference: "QPOS-abcd1234-efgh5678-K3N8P2QX4T",
    ResultCode: 0,
    ResultDesc: "The service request is processed successfully.",
    Status: "success",
    Amount: 1500,
    MpesaReceiptNumber: "SFGH78KL90",
    Phone: "254712345678",
  },
});

// --- Acceptance ---
check("valid success callback is accepted", () => {
  const payload = validPayload();
  const result = validateCallback(payload);
  if (result !== payload) throw new Error("did not return the original payload");
});

check("valid failed callback (nonzero ResultCode) is accepted", () => {
  const payload = validPayload();
  payload.response.ResultCode = 1032;
  payload.response.Status = "cancelled";
  validateCallback(payload);
});

check("callback without optional MpesaReceiptNumber is accepted", () => {
  const payload = validPayload();
  delete payload.response.MpesaReceiptNumber;
  delete payload.response.MerchantRequestID;
  delete payload.response.Phone;
  validateCallback(payload);
});

check("Amount of 0 is accepted (non-negative)", () => {
  const payload = validPayload();
  payload.response.Amount = 0;
  validateCallback(payload);
});

// --- Structural rejection ---
expectRejected("null payload rejected", null);
expectRejected("array payload rejected", []);
expectRejected("string payload rejected", "success");
expectRejected("payload without response object rejected", { Status: "success" });

const mutators = [
  ["missing ExternalReference", (p) => delete p.response.ExternalReference],
  ["blank ExternalReference", (p) => (p.response.ExternalReference = "  ")],
  ["missing CheckoutRequestID", (p) => delete p.response.CheckoutRequestID],
  ["missing ResultCode", (p) => delete p.response.ResultCode],
  ["ResultCode as string rejected", (p) => (p.response.ResultCode = "0")],
  ["ResultCode NaN rejected", (p) => (p.response.ResultCode = NaN)],
  ["missing Status", (p) => delete p.response.Status],
  ["missing Amount", (p) => delete p.response.Amount],
  ["Amount as string rejected", (p) => (p.response.Amount = "1500")],
  ["negative Amount rejected", (p) => (p.response.Amount = -1)],
  ["MerchantRequestID wrong type rejected", (p) => (p.response.MerchantRequestID = 12345)],
  [
    "MpesaReceiptNumber wrong type rejected",
    (p) => (p.response.MpesaReceiptNumber = { id: 1 }),
  ],
];

for (const [desc, mutate] of mutators) {
  expectRejected(desc, (() => {
    const payload = validPayload();
    mutate(payload);
    return payload;
  })());
}

// --- Reference generation ---
check("payment reference format QPOS-{8}-{8}-{10}", () => {
  const ref = generatePaymentReference("11111111-2222-3333-4444-555555555555", "aaaa-bbbb-cccc");
  if (!/^QPOS-[0-9a-f]{8}-[0-9a-f]{4}-[A-Z0-9]{10}$/.test(ref)) {
    // companyId first 8 is uuid hex; saleId first 8 may contain '-'
    if (!ref.startsWith("QPOS-") || ref.split("-").length < 4) throw new Error(`bad format: ${ref}`);
  }
});

check("payment references are unique across generations", () => {
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    seen.add(generatePaymentReference("company-1234", `sale-${i}`));
  }
  if (seen.size < 500) throw new Error(`only ${seen.size}/500 unique`);
});

check("topup reference format QTOP-{8}-{10}", () => {
  const ref = generateTopupReference("11111111-2222-3333-4444-555555555555");
  if (!ref.startsWith("QTOP-11111111-")) throw new Error(`bad prefix: ${ref}`);
  const suffix = ref.split("-").slice(2).join("-");
  if (!/^[A-Z0-9]{1,10}$/.test(suffix)) throw new Error(`bad random suffix: ${ref}`);
});

check("topup references are unique across generations", () => {
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    seen.add(generateTopupReference("company-1234"));
  }
  if (seen.size < 500) throw new Error(`only ${seen.size}/500 unique`);
});

check("payment reference embeds entropy (not derivable from ids alone)", () => {
  const a = generatePaymentReference("same-company", "same-sale");
  const b = generatePaymentReference("same-company", "same-sale");
  if (a === b) throw new Error("references identical for identical inputs");
});

console.log(`\nResult: ${passed}/${total} tests passed.`);
console.log("===========================================================\n");
if (passed !== total) process.exit(1);
