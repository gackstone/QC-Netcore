import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { createClient } from "@supabase/supabase-js"
import { getTransactionStatus } from "@/lib/integrations/payhero"

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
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

    const { data: transaction, error: fetchError } = await supabaseAdmin
      .from("payment_transactions")
      .select("id, company_id, sale_id, status, amount, mpesa_receipt, external_reference, result_description, created_at")
      .eq("id", id)
      .single()

    if (fetchError || !transaction) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
    }

    if (transaction.company_id !== callerProfile.company_id) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
    }

    if (transaction.status === "pending" || transaction.status === "processing") {
      try {
        const payheroStatus = await getTransactionStatus(transaction.external_reference)

        if (payheroStatus.status === "SUCCESS") {
          await supabaseAdmin
            .from("payment_transactions")
            .update({
              status: "completed",
              mpesa_receipt: payheroStatus.provider_reference || null,
              provider_transaction_id: payheroStatus.third_party_reference || null,
              completed_at: new Date().toISOString(),
            })
            .eq("id", transaction.id)

          if (transaction.sale_id) {
            await supabaseAdmin
              .from("sales")
              .update({
                mpesa_reference: payheroStatus.provider_reference || null,
                status: "completed",
                amount_paid: transaction.amount,
              })
              .eq("id", transaction.sale_id)
          }

          return NextResponse.json({
            status: "completed",
            mpesa_receipt: payheroStatus.provider_reference,
            amount: transaction.amount,
            sale_id: transaction.sale_id,
          })
        } else if (payheroStatus.status === "FAILED") {
          await supabaseAdmin
            .from("payment_transactions")
            .update({
              status: "failed",
              result_description: "Payment failed",
              failed_at: new Date().toISOString(),
            })
            .eq("id", transaction.id)

          return NextResponse.json({
            status: "failed",
            result_description: "Payment failed",
          })
        }
      } catch {
        // PayHero query failed, return current DB status
      }
    }

    return NextResponse.json({
      status: transaction.status,
      mpesa_receipt: transaction.mpesa_receipt,
      amount: transaction.amount,
      sale_id: transaction.sale_id,
      result_description: transaction.result_description,
    })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
