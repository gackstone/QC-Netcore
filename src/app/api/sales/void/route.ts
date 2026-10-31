import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME, getClientIp } from "@/lib/auth-security"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function POST(request: Request) {
  try {
    let userId: string | null = null

    try {
      const supabase = await createServerSupabaseClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.id) userId = user.id
    } catch {
      // Fallback
    }

    const cookieStore = await cookies()
    if (!userId) {
      const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value
      if (sessionCookie) {
        try {
          const decoded = JSON.parse(
            Buffer.from(sessionCookie, "base64url").toString("utf8")
          )
          if (decoded?.uid && (!decoded.exp || decoded.exp > Date.now())) {
            userId = decoded.uid
          }
        } catch {
          // Invalid session
        }
      }
    }

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { sale_id, reason = "Customer Cancellation", action_type = "void" } = body

    if (!sale_id) {
      return NextResponse.json({ error: "sale_id is required" }, { status: 400 })
    }

    const admin = getSupabaseAdmin()

    // 1. Permission Check: only manager, admin, or owner can void/refund
    const { data: userRecord } = await admin
      .from("users")
      .select("id, full_name, email, role, company_id")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (!userRecord || !userRecord.company_id) {
      return NextResponse.json({ error: "User not found" }, { status: 403 })
    }

    if (!["owner", "admin", "manager"].includes(userRecord.role)) {
      return NextResponse.json(
        { error: "Permission denied: Only store managers or administrators can void or refund transactions" },
        { status: 403 }
      )
    }

    // 2. Query original sale and its items
    const { data: originalSale } = await admin
      .from("sales")
      .select("*, sale_items(*)")
      .eq("company_id", userRecord.company_id)
      .eq("id", sale_id)
      .maybeSingle()

    if (!originalSale) {
      return NextResponse.json({ error: "Sale record not found" }, { status: 404 })
    }

    if (originalSale.status === "cancelled" || originalSale.status === "refunded") {
      return NextResponse.json(
        { error: `This sale has already been ${originalSale.status}` },
        { status: 400 }
      )
    }

    const newStatus = action_type === "refund" ? "refunded" : "cancelled"
    const nowIso = new Date().toISOString()
    const origTicket = originalSale.ticket_number || originalSale.invoice_number

    // 3. Update original sale with void/refund metadata
    const { error: voidFullErr } = await admin
      .from("sales")
      .update({
        status: newStatus,
        void_reason: reason,
        voided_at: nowIso,
        voided_by: userRecord.id,
      })
      .eq("id", originalSale.id)

    if (voidFullErr) {
      await admin
        .from("sales")
        .update({
          status: newStatus,
          notes: `Void/Refund (${reason}) by ${userRecord.full_name || userRecord.email} at ${nowIso}`,
        })
        .eq("id", originalSale.id)
    }

    // 4. Create linked adjustment sale record
    const adjTicket = `${action_type.toUpperCase()}-${origTicket}`
    const { error: adjFullErr } = await admin
      .from("sales")
      .insert({
        company_id: userRecord.company_id,
        branch_id: originalSale.branch_id,
        user_id: userRecord.id,
        customer_id: originalSale.customer_id,
        invoice_number: adjTicket,
        ticket_number: adjTicket,
        parent_sale_id: originalSale.id,
        status: newStatus,
        payment_method: originalSale.payment_method,
        subtotal: -Number(originalSale.subtotal || 0),
        tax_amount: -Number(originalSale.tax_amount || 0),
        discount_amount: 0,
        total_amount: -Number(originalSale.total_amount || 0),
        amount_paid: -Number(originalSale.amount_paid || 0),
        change_amount: 0,
        notes: `Adjustment for ${origTicket}: ${reason}`,
      })

    if (adjFullErr) {
      await admin
        .from("sales")
        .insert({
          company_id: userRecord.company_id,
          branch_id: originalSale.branch_id,
          user_id: userRecord.id,
          customer_id: originalSale.customer_id,
          invoice_number: adjTicket,
          status: newStatus,
          payment_method: originalSale.payment_method,
          subtotal: -Number(originalSale.subtotal || 0),
          tax_amount: -Number(originalSale.tax_amount || 0),
          discount_amount: 0,
          total_amount: -Number(originalSale.total_amount || 0),
          amount_paid: -Number(originalSale.amount_paid || 0),
          change_amount: 0,
          notes: `Adjustment for ${origTicket}: ${reason}`,
        })
    }

    // 5. Restore stock movements for tracked inventory
    if (originalSale.sale_items && Array.isArray(originalSale.sale_items)) {
      for (const item of originalSale.sale_items) {
        try {
          await admin.from("stock_movements").insert({
            company_id: userRecord.company_id,
            branch_id: originalSale.branch_id,
            product_id: item.product_id,
            type: action_type === "refund" ? "return" : "adjustment",
            quantity: Math.abs(Number(item.quantity) || 1), // positive quantity adds back to stock
            reference_type: "sale_void",
            reference_id: originalSale.id,
            notes: `Inventory restored from ${action_type} of ${origTicket}`,
            performed_by: userRecord.id,
          })
        } catch {
          // Stock movement optional
        }
      }
    }

    // 6. Record in audit log
    const clientIp = getClientIp(request)
    try {
      await admin.from("audit_logs").insert({
        company_id: userRecord.company_id,
        user_id: userRecord.id,
        table_name: "sales",
        record_id: originalSale.id,
        action: `sale_${action_type}`,
        old_data: { status: originalSale.status, total: originalSale.total_amount },
        new_data: {
          status: newStatus,
          void_reason: reason,
          adjustment_ticket: adjTicket,
          performed_by: userRecord.full_name || userRecord.email,
          timestamp: nowIso,
        },
        ip_address: clientIp !== "127.0.0.1" ? clientIp : null,
      })
    } catch {
      // Audit log fallback
    }

    return NextResponse.json({
      success: true,
      originalTicket: origTicket,
      adjustmentTicket: adjTicket,
      status: newStatus,
    })
  } catch (error: any) {
    console.error("Void/Refund API error:", error)
    return NextResponse.json({ error: error.message || "Failed to process cancellation" }, { status: 500 })
  }
}
