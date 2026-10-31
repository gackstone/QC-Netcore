import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-security"
import { getSubscriptionSummary } from "@/lib/subscriptions"
import { createApiErrorResponse } from "@/lib/user-messages"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET() {
  try {
    let userId: string | null = null

    // 1. Supabase SSR auth check
    try {
      const supabase = await createServerSupabaseClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user?.id) userId = user.id
    } catch {}

    // 2. Cookie fallback
    if (!userId) {
      const cookieStore = await cookies()
      const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value
      if (sessionCookie) {
        try {
          const decoded = JSON.parse(
            Buffer.from(sessionCookie, "base64url").toString("utf8")
          )
          if (decoded?.uid && (!decoded.exp || decoded.exp > Date.now())) {
            userId = decoded.uid
          }
        } catch {}
      }
    }

    if (!userId) {
      return createApiErrorResponse("AUTH_UNAUTHORIZED", { status: 401 })
    }

    const supabaseAdmin = getSupabaseAdmin()
    const { data: userProfile, error: userError } = await supabaseAdmin
      .from("users")
      .select("company_id")
      .eq("id", userId)
      .maybeSingle()

    if (userError || !userProfile?.company_id) {
      return createApiErrorResponse("AUTH_UNAUTHORIZED", { status: 401 })
    }

    const summary = await getSubscriptionSummary(userProfile.company_id)
    return NextResponse.json({
      success: true,
      ...summary,
    })
  } catch (error) {
    return createApiErrorResponse("UNEXPECTED_ERROR", {
      status: 500,
      errorDetails: error,
      context: "GET_CURRENT_SUBSCRIPTION",
    })
  }
}
