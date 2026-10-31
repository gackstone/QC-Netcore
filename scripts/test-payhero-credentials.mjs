// PayHero tenant credential encryption tests (AES-256-GCM at rest)
import { register } from "node:module";
register("./ts-alias-hooks.mjs", import.meta.url);

const {
  encryptCredentials,
  decryptCredentials,
  maskSecret,
  maskUsername,
  CredentialsCryptoError,
} = await import("../src/lib/payments/credentials.ts");

console.log("\n============ PAYHERO CREDENTIAL ENCRYPTION TESTS ============");

process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY = "a".repeat(64);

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

function assertThrows(fn, ErrorClass, desc) {
  total++;
  try {
    fn();
    console.log(`[FAIL] ${desc}: no error thrown`);
  } catch (err) {
    if (err instanceof ErrorClass) {
      passed++;
      console.log(`[PASS] ${desc}`);
    } else {
      console.log(`[FAIL] ${desc}: wrong error type (${err.name}: ${err.message})`);
    }
  }
}

// 1. Round-trip
check("encrypt → decrypt round-trip preserves credentials", () => {
  const original = { apiUsername: "quantum_shop", apiPassword: "s3cret-p@ss" };
  const payload = encryptCredentials(original);
  const decrypted = decryptCredentials(payload);
  if (decrypted.apiUsername !== original.apiUsername) throw new Error("username mismatch");
  if (decrypted.apiPassword !== original.apiPassword) throw new Error("password mismatch");
});

// 2. Payload format: base64(iv).base64(tag).base64(ct)
check("payload format is iv.tag.ciphertext (3 base64 parts)", () => {
  const payload = encryptCredentials({ apiUsername: "u", apiPassword: "p" });
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error(`expected 3 parts, got ${parts.length}`);
  for (const part of parts) Buffer.from(part, "base64");
});

// 3. Ciphertext never contains the plaintext password
check("ciphertext does not leak plaintext password", () => {
  const payload = encryptCredentials({ apiUsername: "user1", apiPassword: "supersecret123" });
  if (payload.includes("supersecret123")) throw new Error("password leaked in payload");
});

// 4. Fresh IV per encryption (same input → different payloads)
check("each encryption uses a fresh IV (non-deterministic payload)", () => {
  const creds = { apiUsername: "u", apiPassword: "p" };
  if (encryptCredentials(creds) === encryptCredentials(creds)) {
    throw new Error("payloads identical — IV is not random");
  }
});

// 5. Tampered ciphertext fails authentication
assertThrows(() => {
  const payload = encryptCredentials({ apiUsername: "u", apiPassword: "password1" });
  const [iv, tag, ct] = payload.split(".");
  const bytes = Buffer.from(ct, "base64");
  bytes[bytes.length - 1] ^= 0xff;
  decryptCredentials(`${iv}.${tag}.${bytes.toString("base64")}`);
}, CredentialsCryptoError, "tampered ciphertext is rejected (GCM auth tag)");

// 6. Wrong key fails
assertThrows(() => {
  const payload = encryptCredentials({ apiUsername: "u", apiPassword: "p" });
  process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY = "b".repeat(64);
  try {
    decryptCredentials(payload);
  } finally {
    process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY = "a".repeat(64);
  }
}, CredentialsCryptoError, "wrong key is rejected");

// 7. Missing key
assertThrows(
  () => {
    delete process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY;
    try {
      encryptCredentials({ apiUsername: "u", apiPassword: "p" });
    } finally {
      process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY = "a".repeat(64);
    }
  },
  CredentialsCryptoError,
  "missing encryption key raises CredentialsCryptoError"
);

// 8. Malformed key
assertThrows(
  () => {
    process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY = "short";
    try {
      encryptCredentials({ apiUsername: "u", apiPassword: "p" });
    } finally {
      process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY = "a".repeat(64);
    }
  },
  CredentialsCryptoError,
  "non-64-hex key raises CredentialsCryptoError"
);

// 9. Malformed payload
assertThrows(
  () => decryptCredentials("not-a-valid-payload"),
  CredentialsCryptoError,
  "malformed payload raises CredentialsCryptoError"
);

// 10. Incomplete credentials rejected at encrypt time
assertThrows(
  () => encryptCredentials({ apiUsername: "", apiPassword: "p" }),
  CredentialsCryptoError,
  "empty username rejected at encrypt time"
);

// 11. Masking
check("maskSecret keeps last 4 chars only", () => {
  const masked = maskSecret("topsecretvalue");
  if (masked !== "****alue") throw new Error(`got ${masked}`);
});
check("maskSecret of short value shows full mask", () => {
  if (maskSecret("abc") !== "****") throw new Error("short value not fully masked");
});
check("maskUsername keeps first 2 + last 2", () => {
  const masked = maskUsername("quantum_shop");
  if (masked !== "qu***op") throw new Error(`got ${masked}`);
});
check("masking never includes the raw secret", () => {
  const secret = "supersecretpassword";
  if (maskSecret(secret).includes(secret)) throw new Error("secret leaked");
});

console.log(`\nResult: ${passed}/${total} tests passed.`);
console.log("=============================================================\n");
if (passed !== total) process.exit(1);
