import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import type { StkCallbackResult } from "@/lib/integrations/mpesa"

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
  try {
    const body: StkCallbackResult = await request.json()
    const callback = body.Body?.stkCallback

    if (!callback) {
      return NextResponse.json({ error: "Invalid callback payload" }, { status: 400 })
    }

    const { CheckoutRequestID, MerchantRequestID, ResultCode, ResultDesc, CallbackMetadata } = callback

    const { data: transaction, error: fetchError } = await supabaseAdmin
      .from("mpesa_transactions")
      .select("id, sale_id, company_id, branch_id, user_id")
      .eq("checkout_request_id", CheckoutRequestID)
      .single()

    if (fetchError || !transaction) {
      console.error("M-Pesa callback: unknown CheckoutRequestID:", CheckoutRequestID)
      return NextResponse.json({ ResultCode: 0, ResultDesc: "OK" })
    }

    let mpesaReceipt: string | null = null
    let amount: number | null = null
    let phoneNumber: string | null = null
    let transactionDate: string | null = null

    if (CallbackMetadata?.Item) {
      for (const item of CallbackMetadata.Item) {
        switch (item.Name) {
          case "MpesaReceiptNumber":
            mpesaReceipt = String(item.Value)
            break
          case "Amount":
            amount = Number(item.Value)
            break
          case "PhoneNumber":
            phoneNumber = String(item.Value)
            break
          case "TransactionDate":
            transactionDate = String(item.Value)
            break
        }
      }
    }

    const isSuccess = ResultCode === 0
    const newStatus = isSuccess ? "success" : "failed"

    const { error: updateError } = await supabaseAdmin
      .from("mpesa_transactions")
      .update({
        status: newStatus,
        result_code: String(ResultCode),
        result_desc: ResultDesc,
        mpesa_receipt: mpesaReceipt,
        callback_payload: body,
        callback_received_at: new Date().toISOString(),
      })
      .eq("id", transaction.id)

    if (updateError) {
      console.error("M-Pesa callback: failed to update transaction:", updateError)
    }

    if (isSuccess && transaction.sale_id && mpesaReceipt) {
      const { error: saleUpdateError } = await supabaseAdmin
        .from("sales")
        .update({
          mpesa_reference: mpesaReceipt,
          status: "completed",
          amount_paid: amount || undefined,
        })
        .eq("id", transaction.sale_id)

      if (saleUpdateError) {
        console.error("M-Pesa callback: failed to update sale:", saleUpdateError)
      }
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "OK" })
  } catch (error) {
    console.error("M-Pesa callback error:", error)
    return NextResponse.json({ ResultCode: 0, ResultDesc: "OK" })
  }
}
