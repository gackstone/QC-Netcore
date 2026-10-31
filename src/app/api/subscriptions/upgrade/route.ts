import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-security"
import { initiateSubscriptionPayment } from "@/lib/subscriptions"
import { createApiErrorResponse } from "@/lib/user-messages"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function POST(request: Request) {
  try {
    let userId: string | null = null

    try {
      const supabase = await createServerSupabaseClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user?.id) userId = user.id
    } catch {}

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
      .select("company_id, role")
      .eq("id", userId)
      .maybeSingle()

    if (userError || !userProfile?.company_id) {
      return createApiErrorResponse("AUTH_UNAUTHORIZED", { status: 401 })
    }

    if (userProfile.role !== "owner" && userProfile.role !== "admin") {
      return createApiErrorResponse("AUTH_FORBIDDEN", { status: 403 })
    }

    const body = await request.json()
    const { planId, billingInterval, phoneNumber } = body

    if (!planId || !["starter", "standard", "premium"].includes(planId)) {
      return NextResponse.json(
        { ok: false, message: "Please select a valid subscription plan." },
        { status: 400 }
      )
    }

    if (!phoneNumber || phoneNumber.trim().length < 9) {
      return NextResponse.json(
        { ok: false, message: "Please enter a valid M-Pesa phone number." },
        { status: 400 }
      )
    }

    const result = await initiateSubscriptionPayment({
      companyId: userProfile.company_id,
      planId,
      billingInterval: billingInterval === "annual" ? "annual" : "monthly",
      phoneNumber: phoneNumber.trim(),
    })

    return NextResponse.json(result)
  } catch (error: any) {
    return createApiErrorResponse("PAYMENT_FAILED", {
      status: 502,
      errorDetails: error,
      context: "SUBSCRIPTION_UPGRADE_STK",
    })
  }
}
