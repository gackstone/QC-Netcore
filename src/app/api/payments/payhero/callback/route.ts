import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { validateCallback } from "@/lib/integrations/payhero"

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
  try {
    const rawBody = await request.text()
    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
    }

    let callback
    try {
      callback = validateCallback(body)
    } catch {
      return NextResponse.json({ error: "Invalid callback payload" }, { status: 400 })
    }

    const { response } = callback
    const {
      ExternalReference,
      CheckoutRequestID,
      MerchantRequestID,
      MpesaReceiptNumber,
      Amount,
      Phone,
      ResultCode,
      ResultDesc,
      Status,
    } = response

    const { data: transaction, error: fetchError } = await supabaseAdmin
      .from("payment_transactions")
      .select("id, sale_id, company_id, branch_id, user_id, amount, status")
      .eq("external_reference", ExternalReference)
      .single()

    if (fetchError || !transaction) {
      console.error("PayHero callback: unknown ExternalReference:", ExternalReference)
      return NextResponse.json({ status: "ok" })
    }

    if (["completed", "failed", "cancelled"].includes(transaction.status)) {
      return NextResponse.json({ status: "ok" })
    }

    const isSuccess = ResultCode === 0 && Status?.toLowerCase() === "success"

    if (isSuccess && transaction.amount && Amount && Math.abs(transaction.amount - Amount) > 1) {
      console.error("PayHero callback: amount mismatch", {
        expected: transaction.amount,
        received: Amount,
        reference: ExternalReference,
      })

      await supabaseAdmin
        .from("payment_transactions")
        .update({
          status: "failed",
          result_code: String(ResultCode),
          result_description: `Amount mismatch: expected ${transaction.amount}, received ${Amount}`,
          callback_payload: body,
          failed_at: new Date().toISOString(),
        })
        .eq("id", transaction.id)

      return NextResponse.json({ status: "ok" })
    }

    const newStatus = isSuccess ? "completed" : "failed"

    const { error: updateError } = await supabaseAdmin
      .from("payment_transactions")
      .update({
        status: newStatus,
        provider_transaction_id: MerchantRequestID || null,
        checkout_request_id: CheckoutRequestID || null,
        result_code: String(ResultCode),
        result_description: ResultDesc,
        mpesa_receipt: MpesaReceiptNumber || null,
        callback_payload: body,
        completed_at: isSuccess ? new Date().toISOString() : null,
        failed_at: !isSuccess ? new Date().toISOString() : null,
      })
      .eq("id", transaction.id)

    if (updateError) {
      console.error("PayHero callback: failed to update transaction:", updateError)
    }

    if (isSuccess && transaction.sale_id) {
      const { error: saleUpdateError } = await supabaseAdmin
        .from("sales")
        .update({
          mpesa_reference: MpesaReceiptNumber || null,
          status: "completed",
          amount_paid: Amount || transaction.amount,
        })
        .eq("id", transaction.sale_id)

      if (saleUpdateError) {
        console.error("PayHero callback: failed to update sale:", saleUpdateError)
      }
    }

    return NextResponse.json({ status: "ok" })
  } catch (error) {
    console.error("PayHero callback error:", error)
    return NextResponse.json({ status: "ok" })
  }
}
