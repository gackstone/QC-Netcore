import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { createClient } from "@supabase/supabase-js"
import { checkTransactionStatus } from "@/lib/integrations/mpesa"

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()

    const { data: { user: caller }, error: authError } = await supabase.auth.getUser()
    if (authError || !caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("company_id")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const checkoutRequestId = searchParams.get("checkoutRequestId")

    if (!checkoutRequestId) {
      return NextResponse.json({ error: "checkoutRequestId is required" }, { status: 400 })
    }

    const { data: transaction, error: fetchError } = await supabaseAdmin
      .from("mpesa_transactions")
      .select("id, company_id, status, result_code, result_desc, mpesa_receipt, amount, sale_id")
      .eq("checkout_request_id", checkoutRequestId)
      .eq("company_id", callerProfile.company_id)
      .single()

    if (fetchError || !transaction) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
    }

    if (transaction.status === "pending") {
      try {
        const darajaStatus = await checkTransactionStatus(checkoutRequestId)

        if (darajaStatus.ResultCode === "0") {
          await supabaseAdmin
            .from("mpesa_transactions")
            .update({
              status: "success",
              result_code: darajaStatus.ResultCode,
              result_desc: darajaStatus.ResultDesc,
            })
            .eq("id", transaction.id)

          return NextResponse.json({
            status: "success",
            result_code: darajaStatus.ResultCode,
            result_desc: darajaStatus.ResultDesc,
          })
        } else if (darajaStatus.ResultCode === "1032") {
          await supabaseAdmin
            .from("mpesa_transactions")
            .update({
              status: "failed",
              result_code: "1032",
              result_desc: "Request cancelled by user",
            })
            .eq("id", transaction.id)

          return NextResponse.json({
            status: "failed",
            result_code: "1032",
            result_desc: "Request cancelled by user",
          })
        } else if (darajaStatus.ResultCode === "1037") {
          return NextResponse.json({
            status: "pending",
            result_desc: "DS timeout user cannot be reached",
          })
        }
      } catch {
        // Daraja query failed, return current DB status
      }
    }

    return NextResponse.json({
      status: transaction.status,
      result_code: transaction.result_code,
      result_desc: transaction.result_desc,
      mpesa_receipt: transaction.mpesa_receipt,
      amount: transaction.amount,
      sale_id: transaction.sale_id,
    })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
