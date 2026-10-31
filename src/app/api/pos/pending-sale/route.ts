import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import { authenticate } from "@/lib/payments/route-auth"

// POST /api/pos/pending-sale — cancel an unpaid M-Pesa pending sale after a
// failed / timed-out / operator-cancelled STK push. Server-side because the
// sales UPDATE RLS policy requires manager+, while cashiers create these
// pending sales at the POS.

export async function POST(request: Request) {
  try {
    const auth = await authenticate(["owner", "admin", "manager", "cashier"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const body = await request.json()
    const saleId = typeof body.sale_id === "string" ? body.sale_id.trim() : ""
    if (!saleId) {
      return NextResponse.json({ error: "sale_id is required" }, { status: 400 })
    }

    const admin = getSupabaseAdmin()
    const { data: sale } = await admin
      .from("sales")
      .select("id, company_id, user_id, status, payment_method")
      .eq("id", saleId)
      .maybeSingle()

    if (!sale || sale.company_id !== auth.profile.company_id) {
      return NextResponse.json({ error: "Sale not found" }, { status: 404 })
    }

    if (auth.profile.role === "cashier" && sale.user_id !== auth.profile.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    if (sale.status !== "pending") {
      return NextResponse.json(
        { error: `Sale is ${sale.status} — nothing to cancel` },
        { status: 400 }
      )
    }

    // CAS on status='pending' so a late-arriving payment callback cannot race
    // this cancellation into a double state change.
    const { data: updated } = await admin
      .from("sales")
      .update({
        status: "cancelled",
        void_reason: "M-Pesa payment failed or cancelled",
        voided_at: new Date().toISOString(),
        voided_by: auth.profile.id,
      })
      .eq("id", saleId)
      .eq("status", "pending")
      .select("id, status")
      .maybeSingle()

    if (!updated) {
      return NextResponse.json(
        { error: "Sale is no longer pending" },
        { status: 409 }
      )
    }

    return NextResponse.json({ success: true, status: updated.status })
  } catch (error) {
    console.error("Cancel pending sale error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
