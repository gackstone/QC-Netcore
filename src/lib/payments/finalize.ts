// Idempotent finalization of a paid M-Pesa sale.
// Used by BOTH the PayHero callback route and the payment status route —
// whichever runs first completes the sale; the other sees alreadyFinalized.
// The compare-and-set on status='pending' guarantees stock is deducted once.

import type { SupabaseClient } from "@supabase/supabase-js"

export interface FinalizeSaleResult {
  finalized: boolean
  alreadyFinalized: boolean
  error: string | null
  sale: { id: string; company_id: string; branch_id: string | null } | null
}

interface SaleItemStockRow {
  product_id?: string
  quantity?: unknown
  products?: { track_stock?: boolean } | Array<{ track_stock?: boolean }> | null
}

export async function finalizePaidMpesaSale(
  admin: SupabaseClient,
  params: {
    saleId: string
    companyId: string
    mpesaReceipt?: string | null
    amountPaid?: number | null
  }
): Promise<FinalizeSaleResult> {
  const { saleId, companyId, mpesaReceipt, amountPaid } = params

  const updatePayload: Record<string, unknown> = { status: "completed" }
  if (mpesaReceipt) updatePayload.mpesa_reference = mpesaReceipt
  if (amountPaid !== undefined && amountPaid !== null && Number(amountPaid) > 0) {
    updatePayload.amount_paid = Number(amountPaid)
  }

  const { data: updated, error } = await admin
    .from("sales")
    .update(updatePayload)
    .eq("id", saleId)
    .eq("company_id", companyId)
    .eq("status", "pending")
    .select("id, company_id, branch_id, user_id")
    .maybeSingle()

  if (error) {
    console.error("finalizePaidMpesaSale: update failed:", error)
    return { finalized: false, alreadyFinalized: false, error: error.message, sale: null }
  }

  if (!updated) {
    // CAS missed: sale already completed, cancelled, or missing.
    const { data: current } = await admin
      .from("sales")
      .select("id, status, company_id, branch_id")
      .eq("id", saleId)
      .maybeSingle()

    if (current && current.status === "completed") {
      return {
        finalized: false,
        alreadyFinalized: true,
        error: null,
        sale: { id: current.id, company_id: current.company_id, branch_id: current.branch_id },
      }
    }
    return {
      finalized: false,
      alreadyFinalized: false,
      error: current ? `sale is ${current.status}` : "sale not found",
      sale: null,
    }
  }

  // Deduct stock exactly once (mirrors POST /api/pos/checkout behavior).
  if (updated.branch_id) {
    try {
      const { data: items } = await admin
        .from("sale_items")
        .select("product_id, quantity, products(track_stock)")
        .eq("sale_id", saleId)

      for (const item of (items ?? []) as SaleItemStockRow[]) {
        const embedded = Array.isArray(item.products) ? item.products[0] : item.products
        const trackStock = embedded?.track_stock ?? true
        const productId = item.product_id
        if (!trackStock || !productId) continue
        try {
          await admin.from("stock_movements").insert({
            company_id: companyId,
            branch_id: updated.branch_id,
            product_id: productId,
            type: "sale",
            quantity: -Math.abs(Number(item.quantity) || 1),
            reference_type: "sale",
            reference_id: saleId,
            performed_by: updated.user_id || null,
          })
        } catch (err) {
          console.warn("finalizePaidMpesaSale: stock movement skipped:", err)
        }
      }
    } catch (err) {
      console.warn("finalizePaidMpesaSale: stock deduction lookup failed:", err)
    }
  }

  return { finalized: true, alreadyFinalized: false, error: null, sale: updated }
}
