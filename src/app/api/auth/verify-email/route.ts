import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { hashToken } from "@/lib/auth-security"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const rawToken = searchParams.get("token")

  if (!rawToken || rawToken.length < 32) {
    return NextResponse.redirect(`${origin}/login?error=invalid_verification_token`)
  }

  try {
    const tokenHash = hashToken(rawToken)
    const supabaseAdmin = getSupabaseAdmin()

    const { data: verification } = await supabaseAdmin
      .from("email_verifications")
      .select("*")
      .eq("token_hash", tokenHash)
      .maybeSingle()

    if (!verification || verification.verified_at || new Date(verification.expires_at).getTime() <= Date.now()) {
      return NextResponse.redirect(`${origin}/login?error=expired_verification_token`)
    }

    const nowIso = new Date().toISOString()

    await Promise.allSettled([
      supabaseAdmin
        .from("email_verifications")
        .update({ verified_at: nowIso })
        .eq("id", verification.id),
      supabaseAdmin
        .from("users")
        .update({
          status: "active",
          is_active: true,
          email_verified_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", verification.user_id),
      supabaseAdmin.auth.admin.updateUserById(verification.user_id, {
        email_confirm: true,
      }),
    ])

    return NextResponse.redirect(`${origin}/login?verified=1`)
  } catch {
    return NextResponse.redirect(`${origin}/login?error=verification_failed`)
  }
}
