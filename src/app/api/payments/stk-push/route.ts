import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { createClient } from "@supabase/supabase-js"
import { initiateStkPush, generatePaymentReference } from "@/lib/integrations/payhero"
import { formatPhoneNumber } from "@/lib/integrations/mpesa"

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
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

    if (typeof amount !== "number" || amount <= 0) {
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

      const { data: existingPayment } = await supabaseAdmin
        .from("payment_transactions")
        .select("id, status")
        .eq("sale_id", sale_id)
        .in("status", ["pending", "processing"])
        .limit(1)
        .single()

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

    const payheroResponse = await initiateStkPush(
      channel.payhero_channel_id,
      amount,
      formattedPhone,
      externalReference
    )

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
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
