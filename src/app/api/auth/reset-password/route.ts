import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { resetPasswordSchema } from "@/lib/validations"
import {
  checkIpRateLimit,
  getClientIp,
  hashPassword,
  hashToken,
  recordIpFailure,
  verifyCsrfToken,
} from "@/lib/auth-security"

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
      { error: "Too many attempts. Please try again in 15 minutes." },
      { status: 429 }
    )
  }

  try {
    const body = await request.json()
    const parsed = resetPasswordSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password reset input" },
        { status: 400 }
      )
    }

    const { token, password, csrfToken } = parsed.data

    const csrfValid = await verifyCsrfToken(csrfToken)
    if (!csrfValid) {
      return NextResponse.json(
        { error: "Invalid security token. Please refresh and try again." },
        { status: 403 }
      )
    }

    const supabaseAdmin = getSupabaseAdmin()
    let targetUserId: string | null = null

    // Case A: Token-based reset via password_resets table
    if (token && token.length >= 32) {
      const tokenHash = hashToken(token)

      const { data: resetRow, error: resetErr } = await supabaseAdmin
        .from("password_resets")
        .select("*")
        .eq("token_hash", tokenHash)
        .maybeSingle()

      if (resetErr || !resetRow) {
        recordIpFailure(clientIp)
        return NextResponse.json(
          { error: "This password reset link is invalid or has already been used." },
          { status: 400 }
        )
      }

      if (resetRow.used_at) {
        return NextResponse.json(
          { error: "This password reset link has already been used. Please request a new one." },
          { status: 400 }
        )
      }

      if (new Date(resetRow.expires_at).getTime() <= Date.now()) {
        await supabaseAdmin.from("password_resets").delete().eq("id", resetRow.id)
        return NextResponse.json(
          { error: "This password reset link has expired. Please request a new one." },
          { status: 400 }
        )
      }

      // Mark single-use token as used immediately
      await supabaseAdmin
        .from("password_resets")
        .update({ used_at: new Date().toISOString() })
        .eq("id", resetRow.id)

      const { data: userProfile } = await supabaseAdmin
        .from("users")
        .select("id")
        .eq("email", resetRow.email)
        .is("deleted_at", null)
        .maybeSingle()

      if (!userProfile) {
        return NextResponse.json(
          { error: "Unable to reset password for this account." },
          { status: 400 }
        )
      }

      targetUserId = userProfile.id
    } else {
      // Case B: Authenticated Supabase recovery session or first-login forced password change
      const supabaseSSR = await createServerSupabaseClient()
      const {
        data: { user: sessionUser },
      } = await supabaseSSR.auth.getUser()

      if (!sessionUser) {
        recordIpFailure(clientIp)
        return NextResponse.json(
          { error: "Your password reset session has expired. Please request a new reset link." },
          { status: 401 }
        )
      }

      targetUserId = sessionUser.id
    }

    if (!targetUserId) {
      return NextResponse.json(
        { error: "Unable to identify account for password reset." },
        { status: 400 }
      )
    }

    // Update password in Supabase Auth
    const { error: updateAuthErr } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
      password,
      user_metadata: { must_change_password: false },
    })

    if (updateAuthErr) {
      return NextResponse.json(
        { error: "Failed to update password. Please choose a stronger password." },
        { status: 400 }
      )
    }

    // Update password_hash, clear failed_attempts, locked_until, and must_change_password in public.users
    const newPasswordHash = hashPassword(password)
    try {
      await supabaseAdmin
        .from("users")
        .update({
          password_hash: newPasswordHash,
          failed_attempts: 0,
          locked_until: null,
          must_change_password: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", targetUserId)
    } catch {
      await supabaseAdmin
        .from("users")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", targetUserId)
    }

    return NextResponse.json({
      success: true,
      message: "Your password has been updated! You can now sign in.",
    })
  } catch {
    return NextResponse.json(
      { error: "Failed to reset password. Please try again." },
      { status: 500 }
    )
  }
}
