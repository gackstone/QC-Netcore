import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import { validateCallback, PayHeroError } from "@/lib/integrations/payhero"
import { finalizePaidMpesaSale } from "@/lib/payments/finalize"
import { activateSubscriptionAfterPayment } from "@/lib/subscriptions"

// PayHero does not publish a callback signature/HMAC mechanism, so this route
// relies on: strict payload validation, CheckoutRequestID match against the
// stored transaction, amount reconciliation, and reference entropy generated
// at STK initiation. Always answers 200 to well-formed payloads so PayHero
// does not retry-bomb; malformed payloads are rejected with 400.

// Wallet top-up callbacks arrive at the same endpoint — PayHero posts the
// top-up reference (or CheckoutRequestID). Matched, amount-reconciled, and
// finalized idempotently (guarded on status='pending').
async function handleTopupCallback(
  payload: unknown,
  params: {
    externalReference: string
    checkoutRequestId: string
    amount: number
    isSuccess: boolean
    resultDesc: string
  }
): Promise<boolean> {
  const admin = getSupabaseAdmin()
  const { externalReference, checkoutRequestId, amount, isSuccess, resultDesc } = params

  const orParts: string[] = []
  if (externalReference && !/[(),]/.test(externalReference)) {
    orParts.push(`reference.eq.${externalReference}`, `payhero_reference.eq.${externalReference}`)
  }
  if (checkoutRequestId && !/[(),]/.test(checkoutRequestId)) {
    orParts.push(`checkout_request_id.eq.${checkoutRequestId}`)
  }
  if (orParts.length === 0) return false

  const { data: topup } = await admin
    .from("wallet_topup_requests")
    .select("id, company_id, amount, status, payhero_reference")
    .or(orParts.join(","))
    .limit(1)
    .maybeSingle()

  if (!topup) return false
  if (["completed", "failed", "expired"].includes(topup.status)) return true

  if (isSuccess && topup.amount && amount && Math.abs(Number(topup.amount) - amount) > 1) {
    console.error("PayHero callback: top-up amount mismatch", {
      expected: topup.amount,
      received: amount,
      reference: externalReference,
    })
    await admin
      .from("wallet_topup_requests")
      .update({
        status: "failed",
        result_description: `Amount mismatch: expected ${topup.amount}, received ${amount}`,
        callback_payload: payload,
        failed_at: new Date().toISOString(),
      })
      .eq("id", topup.id)
      .eq("status", "pending")
    return true
  }

  const { error: updateError } = await admin
    .from("wallet_topup_requests")
    .update({
      status: isSuccess ? "completed" : "failed",
      result_description: isSuccess
        ? "Wallet top-up confirmed"
        : resultDesc || "Top-up failed",
      payhero_reference: topup.payhero_reference || externalReference,
      callback_payload: payload,
      completed_at: isSuccess ? new Date().toISOString() : null,
      failed_at: !isSuccess ? new Date().toISOString() : null,
    })
    .eq("id", topup.id)
    .eq("status", "pending")

  if (updateError) {
    console.error("PayHero callback: failed to update top-up:", updateError)
  }
  return true
}

export async function POST(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()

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
    } catch (err) {
      const reason = err instanceof PayHeroError ? err.message : "invalid payload"
      console.warn("PayHero callback rejected:", reason)
      return NextResponse.json({ error: "Invalid callback payload" }, { status: 400 })
    }

    const { response } = callback
    const {
      ExternalReference,
      CheckoutRequestID,
      MerchantRequestID,
      MpesaReceiptNumber,
      Amount,
      ResultCode,
      ResultDesc,
      Status,
    } = response

    const { data: transaction, error: fetchError } = await supabaseAdmin
      .from("payment_transactions")
      .select("id, sale_id, company_id, branch_id, user_id, amount, status, checkout_request_id")
      .eq("external_reference", ExternalReference)
      .single()

    if (fetchError || !transaction) {
      // Not a sale payment — check whether this is a wallet top-up callback.
      const topupHandled = await handleTopupCallback(body, {
        externalReference: ExternalReference,
        checkoutRequestId: CheckoutRequestID,
        amount: Amount,
        isSuccess: ResultCode === 0 && Status?.toLowerCase() === "success",
        resultDesc: ResultDesc,
      })
      if (!topupHandled) {
        console.error("PayHero callback: unknown ExternalReference:", ExternalReference)
      }
      return NextResponse.json({ status: "ok" })
    }

    // CheckoutRequestID must match the transaction we initiated. A mismatch
    // means the reference was reused or the payload was spoofed — ignore it.
    if (
      transaction.checkout_request_id &&
      CheckoutRequestID &&
      transaction.checkout_request_id !== CheckoutRequestID
    ) {
      console.error("PayHero callback: CheckoutRequestID mismatch", {
        reference: ExternalReference,
        expected: transaction.checkout_request_id,
        received: CheckoutRequestID,
      })
      return NextResponse.json({ status: "ok" })
    }

    if (["completed", "failed", "cancelled", "expired", "reversed"].includes(transaction.status)) {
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
      const result = await finalizePaidMpesaSale(supabaseAdmin, {
        saleId: transaction.sale_id,
        companyId: transaction.company_id,
        mpesaReceipt: MpesaReceiptNumber || null,
        amountPaid: Amount ?? transaction.amount,
      })
      if (result.error) {
        console.error("PayHero callback: sale finalization failed:", {
          saleId: transaction.sale_id,
          error: result.error,
        })
      }
    }

    return NextResponse.json({ status: "ok" })
  } catch (error) {
    console.error("PayHero callback error:", error)
    return NextResponse.json({ status: "ok" })
  }
}
