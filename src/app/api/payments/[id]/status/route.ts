import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import { getTransactionStatus } from "@/lib/integrations/payhero"
import { finalizePaidMpesaSale } from "@/lib/payments/finalize"
import { buildReceiptForSale, type ReceiptPayload } from "@/lib/payments/receipt"

// Polling endpoint for the POS M-Pesa dialog. Also acts as the reliability
// backstop: if PayHero's callback never arrives, this route reconciles the
// transaction against PayHero's transaction-status API. Finalization is
// idempotent (CAS on sale status) so callback + poll races are safe.

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabaseAdmin = getSupabaseAdmin()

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

    // Build a completed response: finalize the sale (idempotent) and include
    // the receipt so the POS can show/print it without a second round trip.
    const buildCompletedResponse = async (
      mpesaReceipt: string | null,
      resultDescription?: string | null
    ) => {
      let receipt: ReceiptPayload | null = null
      if (transaction.sale_id) {
        const finalize = await finalizePaidMpesaSale(supabaseAdmin, {
          saleId: transaction.sale_id,
          companyId: transaction.company_id,
          mpesaReceipt: mpesaReceipt,
          amountPaid: transaction.amount,
        })
        if (finalize.error) {
          console.error("Status route: sale finalization failed:", {
            saleId: transaction.sale_id,
            error: finalize.error,
          })
        }
        receipt = await buildReceiptForSale(transaction.sale_id)
      }

      return NextResponse.json({
        status: "completed",
        mpesa_receipt: mpesaReceipt,
        amount: transaction.amount,
        sale_id: transaction.sale_id,
        result_description: resultDescription || "Payment received",
        receipt,
      })
    }

    if (transaction.status === "pending" || transaction.status === "processing") {
      try {
        const payheroStatus = await getTransactionStatus(
          transaction.external_reference,
          transaction.company_id
        )

        if (payheroStatus?.status === "SUCCESS") {
          const receiptNumber = payheroStatus.provider_reference || null

          const { error: updateError } = await supabaseAdmin
            .from("payment_transactions")
            .update({
              status: "completed",
              mpesa_receipt: receiptNumber,
              provider_transaction_id: payheroStatus.third_party_reference || null,
              result_description: "Payment received",
              completed_at: new Date().toISOString(),
            })
            .eq("id", transaction.id)
            .eq("company_id", transaction.company_id)

          if (updateError) {
            console.error("Status route: failed to update transaction:", updateError)
          }

          return buildCompletedResponse(receiptNumber, "Payment received")
        } else if (payheroStatus?.status === "FAILED") {
          await supabaseAdmin
            .from("payment_transactions")
            .update({
              status: "failed",
              result_description: payheroStatus.status || "Payment failed",
              failed_at: new Date().toISOString(),
            })
            .eq("id", transaction.id)
            .eq("company_id", transaction.company_id)

          return NextResponse.json({
            status: "failed",
            result_description: "Payment failed",
          })
        }
      } catch (err) {
        // PayHero query failed (timeout/auth/outage) — fall through and report
        // the current DB status; the dialog keeps polling.
      }
    }

    if (transaction.status === "completed") {
      // Callback may have completed this while we were polling — make sure the
      // sale is finalized and hand the receipt to the client.
      return buildCompletedResponse(transaction.mpesa_receipt, transaction.result_description)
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
