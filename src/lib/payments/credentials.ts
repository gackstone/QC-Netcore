import crypto from "crypto"

// AES-256-GCM encryption for tenant-provided PayHero credentials.
// Key source: PAYHERO_CREDENTIALS_ENCRYPTION_KEY — 64 hex chars (32 bytes).
// Stored payload format: base64(iv).base64(authTag).base64(ciphertext)

const ALGORITHM = "aes-256-gcm"
const IV_LENGTH = 12

export class CredentialsCryptoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "CredentialsCryptoError"
  }
}

function getKey(): Buffer {
  const hex = process.env.PAYHERO_CREDENTIALS_ENCRYPTION_KEY
  if (!hex) {
    throw new CredentialsCryptoError(
      "PAYHERO_CREDENTIALS_ENCRYPTION_KEY is not set. Generate one with: openssl rand -hex 32"
    )
  }
  if (!/^[0-9a-fA-F]{64}$/.test(hex.trim())) {
    throw new CredentialsCryptoError(
      "PAYHERO_CREDENTIALS_ENCRYPTION_KEY must be exactly 64 hexadecimal characters (32 bytes)."
    )
  }
  return Buffer.from(hex.trim(), "hex")
}

export interface PayHeroCredentials {
  apiUsername: string
  apiPassword: string
}

export function encryptCredentials(credentials: PayHeroCredentials): string {
  if (!credentials?.apiUsername || !credentials?.apiPassword) {
    throw new CredentialsCryptoError("Both API username and password are required")
  }
  const key = getKey()
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  const plaintext = Buffer.from(
    JSON.stringify({
      apiUsername: credentials.apiUsername,
      apiPassword: credentials.apiPassword,
    }),
    "utf8"
  )
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString("base64")}.${authTag.toString("base64")}.${ciphertext.toString("base64")}`
}

export function decryptCredentials(payload: string): PayHeroCredentials {
  const key = getKey()
  const parts = (payload || "").split(".")
  if (parts.length !== 3) {
    throw new CredentialsCryptoError("Malformed encrypted credentials payload")
  }
  const [ivB64, tagB64, dataB64] = parts
  const iv = Buffer.from(ivB64, "base64")
  const authTag = Buffer.from(tagB64, "base64")
  const ciphertext = Buffer.from(dataB64, "base64")
  if (iv.length !== IV_LENGTH || authTag.length !== 16) {
    throw new CredentialsCryptoError("Malformed encrypted credentials payload")
  }
  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
    decipher.setAuthTag(authTag)
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")
    const parsed = JSON.parse(plaintext)
    if (!parsed?.apiUsername || !parsed?.apiPassword) {
      throw new CredentialsCryptoError("Decrypted credentials are incomplete")
    }
    return { apiUsername: parsed.apiUsername, apiPassword: parsed.apiPassword }
  } catch (err) {
    if (err instanceof CredentialsCryptoError) throw err
    throw new CredentialsCryptoError(
      "Failed to decrypt credentials (key mismatch or corrupted data). Reconnect your PayHero account."
    )
  }
}

/** Mask a secret for display: keeps last 4 chars only. */
export function maskSecret(value: string): string {
  if (!value) return ""
  if (value.length <= 4) return "****"
  return `****${value.slice(-4)}`
}

/** Mask a username for display: keeps first 2 + last 2 chars. */
export function maskUsername(value: string): string {
  if (!value) return ""
  if (value.length <= 4) return `${value[0]}***`
  return `${value.slice(0, 2)}***${value.slice(-2)}`
}
