import crypto from "node:crypto"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"

export const CSRF_COOKIE_NAME = "qc_pos_csrf"
export const SESSION_COOKIE_NAME = "qc_pos_session"

const SESSION_DURATION_DEFAULT_SECONDS = 8 * 60 * 60 // 8 hours
const SESSION_DURATION_REMEMBER_SECONDS = 30 * 24 * 60 * 60 // 30 days

// In-memory IP rate limit store (throttles brute-force by IP in addition to DB user lockout)
interface RateLimitRecord {
  count: number
  firstAttemptAt: number
  lockedUntil: number
}

const ipRateLimits = new Map<string, RateLimitRecord>()
const IP_WINDOW_MS = 15 * 60 * 1000 // 15 minutes
const IP_MAX_ATTEMPTS = 15 // Max failed attempts per IP in 15 min window

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    return forwarded.split(",")[0].trim()
  }
  const realIp = request.headers.get("x-real-ip")
  if (realIp) {
    return realIp.trim()
  }
  return "127.0.0.1"
}

export function checkIpRateLimit(ip: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now()
  const record = ipRateLimits.get(ip)

  if (!record) {
    return { allowed: true, retryAfterSeconds: 0 }
  }

  if (record.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((record.lockedUntil - now) / 1000),
    }
  }

  if (now - record.firstAttemptAt > IP_WINDOW_MS) {
    ipRateLimits.delete(ip)
    return { allowed: true, retryAfterSeconds: 0 }
  }

  return { allowed: true, retryAfterSeconds: 0 }
}

export function recordIpFailure(ip: string): void {
  const now = Date.now()
  const record = ipRateLimits.get(ip)

  if (!record || now - record.firstAttemptAt > IP_WINDOW_MS) {
    ipRateLimits.set(ip, {
      count: 1,
      firstAttemptAt: now,
      lockedUntil: 0,
    })
    return
  }

  record.count += 1
  if (record.count >= IP_MAX_ATTEMPTS) {
    record.lockedUntil = now + IP_WINDOW_MS
  }
}

export function clearIpFailures(ip: string): void {
  ipRateLimits.delete(ip)
}

// Cryptographic Password Hashing (scrypt — Node's built-in equivalent to password_hash/argon2)
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex")
  const derived = crypto.scryptSync(password, salt, 64).toString("hex")
  return `scrypt$${salt}$${derived}`
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  try {
    const parts = storedHash.split("$")
    if (parts.length !== 3 || parts[0] !== "scrypt") return false
    const [, salt, hash] = parts
    const derived = crypto.scryptSync(password, salt, 64)
    const expected = Buffer.from(hash, "hex")
    if (derived.length !== expected.length) return false
    return crypto.timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

// SHA-256 Token Hashing for single-use password reset & email verification tokens
export function generateSecureToken(bytes = 32): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(bytes).toString("hex")
  const tokenHash = hashToken(rawToken)
  return { rawToken, tokenHash }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex")
}

// Input sanitization (strips control chars & HTML tags)
export function sanitizeText(input: unknown, maxLength = 200): string {
  if (typeof input !== "string") return ""
  return input
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLength)
}

// CSRF Token generation and verification
export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex")
}

export async function verifyCsrfToken(submittedToken?: string | null): Promise<boolean> {
  if (!submittedToken || typeof submittedToken !== "string" || submittedToken.length < 32) {
    return false
  }
  try {
    const cookieStore = await cookies()
    const cookieToken = cookieStore.get(CSRF_COOKIE_NAME)?.value
    if (!cookieToken || cookieToken.length !== submittedToken.length) {
      return false
    }
    return crypto.timingSafeEqual(
      Buffer.from(cookieToken, "utf8"),
      Buffer.from(submittedToken, "utf8")
    )
  } catch {
    return false
  }
}

// Session ID regeneration and cookie options (HttpOnly, Secure, SameSite=Lax, 8h or 30d timeout)
export function setAuthSessionCookies(
  response: NextResponse,
  options: { rememberMe: boolean; userId: string; role: string; merchantId: string }
): string {
  const sessionId = crypto.randomBytes(32).toString("hex")
  const maxAge = options.rememberMe
    ? SESSION_DURATION_REMEMBER_SECONDS
    : SESSION_DURATION_DEFAULT_SECONDS
  const isProd = process.env.NODE_ENV === "production"
  const expiresAt = Date.now() + maxAge * 1000

  const sessionPayload = JSON.stringify({
    sid: sessionId,
    uid: options.userId,
    role: options.role,
    mid: options.merchantId,
    exp: expiresAt,
  })
  const encodedPayload = Buffer.from(sessionPayload, "utf8").toString("base64url")

  response.cookies.set(SESSION_COOKIE_NAME, encodedPayload, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge,
  })

  // Rotate CSRF token upon session regeneration
  const newCsrf = generateCsrfToken()
  response.cookies.set(CSRF_COOKIE_NAME, newCsrf, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge,
  })

  return sessionId
}

export function clearAuthSessionCookies(response: NextResponse): void {
  const isProd = process.env.NODE_ENV === "production"
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
  response.cookies.set(CSRF_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
}
