import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import {
  initiateStkPush,
  generatePaymentReference,
  PayHeroError,
} from "@/lib/integrations/payhero"
import { formatPhoneNumber } from "@/lib/integrations/mpesa"
import { rateLimit } from "@/lib/payments/rate-limit"

// PayHero blocks an account after 10 successive failed STK pushes for the
// same phone number — rate limit aggressively before PayHero ever sees them.
const PHONE_LIMIT = { max: 3, windowMs: 60_000 }
const COMPANY_LIMIT = { max: 20, windowMs: 60_000 }

function mapPayHeroError(error: PayHeroError): { status: number; message: string } {
  switch (error.code) {
    case "CONFIG_MISSING":
      return {
        status: 503,
        message:
          "Payments are not configured yet. Add your PayHero credentials in Settings > Payments.",
      }
    case "CONNECTION_ERROR":
    case "CONNECTION_DECRYPT_ERROR":
    case "CONNECTION_LOOKUP_FAILED":
      return { status: 502, message: error.message }
    case "INVALID_PHONE":
      return { status: 400, message: error.message }
    case "PAYHERO_TIMEOUT":
      return { status: 504, message: error.message }
    case "PAYHERO_UNREACHABLE":
      return { status: 502, message: error.message }
    case "PAYHERO_AUTH_ERROR":
      return {
        status: 502,
        message: "PayHero rejected your API credentials. Reconnect your account in Settings > Payments.",
      }
    case "STK_PUSH_REJECTED":
    case "STK_PUSH_ERROR":
    case "PAYHERO_HTTP_ERROR":
      return { status: 502, message: error.message }
    default:
      return { status: 502, message: "Payment provider request failed. Please try again." }
  }
}

export async function POST(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const supabase = await createServerSupabaseClient()

    const { data: { user: caller }, error: authError } = await supabase.auth.getUser()
    if (authError || !caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("id, company_id, branch_id, role")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!["owner", "admin", "manager", "cashier"].includes(callerProfile.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = await request.json()
    const { phone_number, amount, sale_id, payment_channel_id } = body

    if (!phone_number || !amount) {
      return NextResponse.json(
        { error: "Phone number and amount are required" },
        { status: 400 }
      )
    }

    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Amount must be a positive number" }, { status: 400 })
    }

    let formattedPhone: string
    try {
      formattedPhone = formatPhoneNumber(phone_number)
    } catch {
      return NextResponse.json(
        { error: "Invalid phone number. Use format 07XXXXXXXX or +254XXXXXXXXX" },
        { status: 400 }
      )
    }

    const phoneLimit = rateLimit(
      `stk-phone:${callerProfile.company_id}:${formattedPhone}`,
      PHONE_LIMIT
    )
    if (!phoneLimit.ok) {
      return NextResponse.json(
        {
          error: `Too many payment attempts for this number. Please wait ${phoneLimit.retryAfterSeconds} seconds and try again.`,
        },
        { status: 429, headers: { "Retry-After": String(phoneLimit.retryAfterSeconds) } }
      )
    }

    const companyLimit = rateLimit(
      `stk-company:${callerProfile.company_id}`,
      COMPANY_LIMIT
    )
    if (!companyLimit.ok) {
      return NextResponse.json(
        {
          error: `Too many payment attempts right now. Please wait ${companyLimit.retryAfterSeconds} seconds and try again.`,
        },
        { status: 429, headers: { "Retry-After": String(companyLimit.retryAfterSeconds) } }
      )
    }

    let channelId: string
    if (payment_channel_id) {
      const { data: channel, error: channelError } = await supabaseAdmin
        .from("payment_channels")
        .select("id, company_id, payhero_channel_id, status")
        .eq("id", payment_channel_id)
        .single()

      if (channelError || !channel) {
        return NextResponse.json({ error: "Payment channel not found" }, { status: 404 })
      }

      if (channel.company_id !== callerProfile.company_id) {
        return NextResponse.json({ error: "Forbidden — channel does not belong to your company" }, { status: 403 })
      }

      if (channel.status !== "connected") {
        return NextResponse.json({ error: "Payment channel is not active" }, { status: 400 })
      }

      channelId = channel.id
    } else {
      const { data: defaultChannel, error: defaultError } = await supabaseAdmin
        .from("payment_channels")
        .select("id, company_id, payhero_channel_id, status")
        .eq("company_id", callerProfile.company_id)
        .eq("is_default", true)
        .eq("status", "connected")
        .single()

      if (defaultError || !defaultChannel) {
        return NextResponse.json(
          { error: "No active payment channel configured. Please set up a payment channel in Settings > Payments." },
          { status: 400 }
        )
      }

      channelId = defaultChannel.id
    }

    const { data: channel, error: channelFetchError } = await supabaseAdmin
      .from("payment_channels")
      .select("id, payhero_channel_id")
      .eq("id", channelId)
      .single()

    if (channelFetchError || !channel) {
      return NextResponse.json({ error: "Payment channel not found" }, { status: 404 })
    }

    if (sale_id) {
      const { data: sale, error: saleError } = await supabaseAdmin
        .from("sales")
        .select("id, company_id, total_amount, status")
        .eq("id", sale_id)
        .single()

      if (saleError || !sale) {
        return NextResponse.json({ error: "Sale not found" }, { status: 404 })
      }

      if (sale.company_id !== callerProfile.company_id) {
        return NextResponse.json({ error: "Forbidden — sale does not belong to your company" }, { status: 403 })
      }

      if (sale.status === "completed") {
        return NextResponse.json({ error: "Sale is already completed" }, { status: 400 })
      }

      if (sale.status !== "pending") {
        return NextResponse.json({ error: "Sale is no longer open for payment" }, { status: 400 })
      }

      // The STK push must charge exactly what the sale totals — never trust
      // the client-supplied amount for a linked sale.
      const saleTotal = Number(sale.total_amount)
      if (!Number.isFinite(saleTotal) || Math.abs(saleTotal - amount) > 0.01) {
        return NextResponse.json(
          { error: "Amount does not match the sale total. Refresh and try again." },
          { status: 400 }
        )
      }

      const { data: existingPayment } = await supabaseAdmin
        .from("payment_transactions")
        .select("id, status")
        .eq("sale_id", sale_id)
        .in("status", ["pending", "processing"])
        .limit(1)
        .maybeSingle()

      if (existingPayment) {
        return NextResponse.json(
          { error: "A payment is already pending for this sale", payment_id: existingPayment.id },
          { status: 409 }
        )
      }
    }

    const externalReference = generatePaymentReference(
      callerProfile.company_id,
      sale_id || callerProfile.id
    )

    let payheroResponse: Awaited<ReturnType<typeof initiateStkPush>>
    try {
      payheroResponse = await initiateStkPush(
        channel.payhero_channel_id,
        amount,
        formattedPhone,
        externalReference,
        callerProfile.company_id
      )
    } catch (error) {
      if (error instanceof PayHeroError) {
        console.error(`STK push failed [${error.code}]:`, error.message)
        const mapped = mapPayHeroError(error)
        return NextResponse.json({ error: mapped.message }, { status: mapped.status })
      }
      console.error("STK push failed with unexpected error:", error)
      return NextResponse.json(
        { error: "Payment provider request failed. Please try again." },
        { status: 502 }
      )
    }

    const { data: transaction, error: insertError } = await supabaseAdmin
      .from("payment_transactions")
      .insert({
        company_id: callerProfile.company_id,
        branch_id: callerProfile.branch_id,
        sale_id: sale_id || null,
        payment_channel_id: channelId,
        user_id: caller.id,
        provider: "payhero",
        external_reference: externalReference,
        checkout_request_id: payheroResponse.CheckoutRequestID,
        phone_number: formattedPhone,
        amount,
        currency: "KES",
        status: "pending",
      })
      .select("id, external_reference, status")
      .single()

    if (insertError) {
      console.error("Failed to record payment transaction:", insertError)
      return NextResponse.json({ error: "Failed to record payment" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      payment_id: transaction.id,
      external_reference: externalReference,
      checkout_request_id: payheroResponse.CheckoutRequestID,
      status: "pending",
      message: "STK Push sent to customer's phone",
    })
  } catch (error) {
    console.error("STK push route error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
