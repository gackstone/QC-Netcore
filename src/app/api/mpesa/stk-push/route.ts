import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { createClient } from "@supabase/supabase-js"
import { initiateStkPush, formatPhoneNumber } from "@/lib/integrations/mpesa"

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

    const body = await request.json()
    const { phone_number, amount, account_reference, transaction_desc } = body

    if (!phone_number || !amount || !account_reference) {
      return NextResponse.json(
        { error: "Phone number, amount, and account reference are required" },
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

    const stkResponse = await initiateStkPush(
      formattedPhone,
      amount,
      account_reference,
      transaction_desc || `Payment for ${account_reference}`
    )

    const { error: insertError } = await supabaseAdmin
      .from("mpesa_transactions")
      .insert({
        company_id: callerProfile.company_id,
        branch_id: callerProfile.branch_id,
        user_id: caller.id,
        merchant_request_id: stkResponse.MerchantRequestID,
        checkout_request_id: stkResponse.CheckoutRequestID,
        phone_number: formattedPhone,
        amount,
        account_reference,
        transaction_desc: transaction_desc || `Payment for ${account_reference}`,
        status: "pending",
      })

    if (insertError) {
      console.error("Failed to record M-Pesa transaction:", insertError)
    }

    return NextResponse.json({
      success: true,
      checkout_request_id: stkResponse.CheckoutRequestID,
      merchant_request_id: stkResponse.MerchantRequestID,
      customer_message: stkResponse.CustomerMessage,
    })
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
