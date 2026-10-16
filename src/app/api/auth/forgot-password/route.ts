import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { forgotPasswordSchema } from "@/lib/validations"
import {
  checkIpRateLimit,
  generateSecureToken,
  getClientIp,
  recordIpFailure,
  sanitizeText,
  verifyCsrfToken,
} from "@/lib/auth-security"

const GENERIC_MESSAGE =
  "If an account exists for this email, we have sent a password reset link. Please check your inbox."

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function POST(request: Request) {
  const clientIp = getClientIp(request)
  const ipCheck = checkIpRateLimit(clientIp)
  if (!ipCheck.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again in 15 minutes." },
      { status: 429 }
    )
  }

  try {
    const body = await request.json()
    const parsed = forgotPasswordSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please enter a valid email address" },
        { status: 400 }
      )
    }

    const { email, csrfToken } = parsed.data
    const csrfValid = await verifyCsrfToken(csrfToken)
    if (!csrfValid) {
      return NextResponse.json(
        { error: "Invalid security token. Please refresh and try again." },
        { status: 403 }
      )
    }

    const cleanEmail = sanitizeText(email, 150).toLowerCase()
    const supabaseAdmin = getSupabaseAdmin()

    // Check if user exists (never disclose whether they do)
    const { data: userRecord } = await supabaseAdmin
      .from("users")
      .select("id, email, is_active")
      .eq("email", cleanEmail)
      .is("deleted_at", null)
      .maybeSingle()

    if (userRecord) {
      // 1. Generate time-limited (30 min), single-use token and store SHA-256 hash in password_resets
      const { rawToken, tokenHash } = generateSecureToken(32)
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()

      try {
        // Invalidate previous unused reset tokens for this email
        await supabaseAdmin
          .from("password_resets")
          .delete()
          .eq("email", cleanEmail)

        await supabaseAdmin.from("password_resets").insert({
          email: cleanEmail,
          token_hash: tokenHash,
          expires_at: expiresAt,
        })
      } catch {
        // Ignore if password_resets table hasn't been migrated yet
      }

      // 2. Trigger Supabase Auth password recovery email pointing to /reset-password
      const origin = new URL(request.url).origin
      const resetRedirectUrl = `${origin}/reset-password?token=${rawToken}`

      await supabaseAdmin.auth
        .resetPasswordForEmail(cleanEmail, {
          redirectTo: resetRedirectUrl,
        })
        .catch(() => {})
    } else {
      recordIpFailure(clientIp)
    }

    return NextResponse.json({
      success: true,
      message: GENERIC_MESSAGE,
    })
  } catch {
    return NextResponse.json({
      success: true,
      message: GENERIC_MESSAGE,
    })
  }
}
