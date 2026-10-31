import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { getTransactionStatus } from "@/lib/integrations/payhero"
import { activateSubscriptionAfterPayment } from "@/lib/subscriptions"
import { createApiErrorResponse } from "@/lib/user-messages"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const reference = searchParams.get("reference")

  if (!reference) {
    return NextResponse.json({ ok: false, message: "Reference is required" }, { status: 400 })
  }

  const supabaseAdmin = getSupabaseAdmin()

  try {
    const { data: payment, error } = await supabaseAdmin
      .from("subscription_payments")
      .select("status, company_id, plan, amount")
      .eq("external_reference", reference)
      .maybeSingle()

    if (error || !payment) {
      return NextResponse.json({ ok: false, status: "not_found" }, { status: 404 })
    }

    // If already marked completed in DB
    if (payment.status === "completed") {
      return NextResponse.json({
        ok: true,
        status: "completed",
        message: "Payment confirmed. Subscription active!",
      })
    }

    // Query PayHero upstream status
    try {
      const upstreamStatus = await getTransactionStatus(reference, payment.company_id)
      const isSuccess =
        upstreamStatus?.status?.toLowerCase() === "success" ||
        upstreamStatus?.status?.toLowerCase() === "completed"

      if (isSuccess) {
        await activateSubscriptionAfterPayment(reference, upstreamStatus as any)
        return NextResponse.json({
          ok: true,
          status: "completed",
          message: "Payment confirmed. Subscription active!",
        })
      }

      if (
        upstreamStatus?.status?.toLowerCase() === "failed" ||
        upstreamStatus?.status?.toLowerCase() === "cancelled"
      ) {
        await supabaseAdmin
          .from("subscription_payments")
          .update({ status: "failed" })
          .eq("external_reference", reference)

        return NextResponse.json({
          ok: false,
          status: "failed",
          message: "Payment was not completed. Please try again.",
        })
      }
    } catch {
      // Upstream query failed; return current DB status
    }

    return NextResponse.json({
      ok: true,
      status: payment.status,
      message: "Payment pending M-Pesa confirmation...",
    })
  } catch (error) {
    return createApiErrorResponse("UNEXPECTED_ERROR", {
      status: 500,
      errorDetails: error,
      context: "SUBSCRIPTION_STATUS_CHECK",
    })
  }
}
