import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-security"
import { generateAtomicTicket } from "@/lib/ticketing"
import type { ReceiptSettings } from "@/types"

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

    // 1. Resolve user ID from Supabase SSR
    try {
      const supabase = await createServerSupabaseClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.id) {
        userId = user.id
      }
    } catch {
      // Fallback
    }

    // 2. Fallback to qc_pos_session cookie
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
    const {
      branch_id,
      items,
      payment_method = "cash",
      amount_paid = 0,
      change_amount = 0,
      customer_id = null,
      notes = null,
      mpesa_reference = null,
      idempotency_key = null,
    } = body

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 })
    }

    const admin = getSupabaseAdmin()

    // 3. Fetch user and company context
    const { data: userRecord } = await admin
      .from("users")
      .select("id, full_name, email, role, company_id, branch_id")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (!userRecord || !userRecord.company_id) {
      return NextResponse.json({ error: "User or business profile not found" }, { status: 403 })
    }

    const companyId = userRecord.company_id
    const effectiveBranchId = branch_id || userRecord.branch_id

    // 4. Idempotency Check: prevent duplicate sales if retrying
    if (idempotency_key) {
      const { data: existingSale } = await admin
        .from("sales")
        .select("*, sale_items(*)")
        .eq("company_id", companyId)
        .eq("idempotency_key", idempotency_key)
        .maybeSingle()

      if (existingSale) {
        return NextResponse.json({
          success: true,
          sale: existingSale,
          isDuplicate: true,
          ticketNumber: existingSale.ticket_number || existingSale.invoice_number,
        })
      }
    }

    // 5. Fetch company settings for receipt & ticketing configuration
    const [compRes, branchRes, custRes] = await Promise.all([
      admin
        .from("companies")
        .select("*")
        .eq("id", companyId)
        .maybeSingle(),
      effectiveBranchId
        ? admin
            .from("branches")
            .select("*")
            .eq("id", effectiveBranchId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      customer_id
        ? admin
            .from("customers")
            .select("id, full_name, phone")
            .eq("id", customer_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    const companyData = compRes.data
    const branchData = branchRes.data
    const customerData = custRes.data

    const rawSettings = (companyData?.settings as Record<string, any>) || {}
    const receiptSettings: ReceiptSettings = rawSettings.receipt_settings || {
      ticket_prefix: rawSettings.ticket_prefix || "TKT",
      date_format: rawSettings.date_format || "YYYYMMDD",
      include_time: rawSettings.include_time ?? false,
      sequence_length: rawSettings.sequence_length || 4,
      paper_size: rawSettings.paper_size || "80mm",
      receipt_header: companyData?.receipt_header || rawSettings.receipt_header,
      receipt_footer: companyData?.receipt_footer || rawSettings.receipt_footer,
    }

    // 6. Generate server-side atomic ticket number
    const ticketNumber = await generateAtomicTicket(
      companyId,
      effectiveBranchId || "00000000-0000-0000-0000-000000000000",
      receiptSettings
    )

    const invoiceNumber = `INV-${Date.now().toString().slice(-8)}`

    // Calculate totals
    const subtotal = items.reduce((s: number, i: any) => s + (Number(i.unit_price || 0) * Number(i.quantity || 1)), 0)
    const taxAmount = items.reduce((s: number, i: any) => s + (Number(i.tax_amount || 0)), 0)
    const discountAmount = items.reduce((s: number, i: any) => s + (Number(i.discount_amount || i.discount || 0)), 0)
    const totalAmount = subtotal + taxAmount - discountAmount

    // 7. Insert Sale record
    const salePayload: any = {
      company_id: companyId,
      branch_id: effectiveBranchId,
      user_id: userRecord.id,
      customer_id: customer_id || null,
      invoice_number: invoiceNumber,
      ticket_number: ticketNumber,
      idempotency_key: idempotency_key || null,
      reprint_count: 0,
      status: "completed",
      payment_method,
      subtotal,
      tax_amount: taxAmount,
      discount_amount: discountAmount,
      total_amount: totalAmount,
      amount_paid: amount_paid > 0 ? amount_paid : totalAmount,
      change_amount: change_amount > 0 ? change_amount : 0,
      mpesa_reference: mpesa_reference || null,
      notes: notes || null,
    }

    const { data: saleData, error: saleError } = await admin
      .from("sales")
      .insert(salePayload)
      .select()
      .single()

    if (saleError) {
      console.error("Sale insert error:", saleError)
      return NextResponse.json({ error: "Failed to record sale: " + saleError.message }, { status: 500 })
    }

    // 8. Insert Sale Items
    const saleItems = items.map((i: any) => ({
      company_id: companyId,
      sale_id: saleData.id,
      product_id: i.product_id || i.product?.id,
      product_name: i.product_name || i.product?.name || "Item",
      quantity: Number(i.quantity) || 1,
      unit_price: Number(i.unit_price || i.product?.unit_price || 0),
      cost_price: Number(i.cost_price || i.product?.cost_price || 0),
      tax_rate: Number(i.tax_rate || i.product?.tax_rate || 0),
      discount_amount: Number(i.discount_amount || i.discount || 0),
      total: Number(i.total || (Number(i.quantity || 1) * Number(i.unit_price || 0))),
    }))

    const { error: itemsError } = await admin.from("sale_items").insert(saleItems)
    if (itemsError) {
      console.error("Sale items insert error:", itemsError)
    }

    // 9. Stock movement adjustments
    for (const item of items) {
      const prodId = item.product_id || item.product?.id
      const trackStock = item.product?.track_stock ?? true
      if (trackStock && prodId && effectiveBranchId) {
        try {
          await admin.from("stock_movements").insert({
            company_id: companyId,
            branch_id: effectiveBranchId,
            product_id: prodId,
            type: "sale",
            quantity: -Math.abs(Number(item.quantity) || 1),
            reference_type: "sale",
            reference_id: saleData.id,
            performed_by: userRecord.id,
          })
        } catch {
          // Stock movement log optional
        }
      }
    }

    // 10. Construct standardized Receipt payload
    const receiptData = {
      invoiceNumber: saleData.invoice_number,
      ticketNumber: saleData.ticket_number || ticketNumber,
      createdAt: saleData.created_at,
      cashierName: userRecord.full_name || userRecord.email,
      customerName: customerData?.full_name || "Walk-in Customer",
      items: saleItems.map((si: any) => ({
        id: si.product_id,
        name: si.product_name,
        quantity: si.quantity,
        unitPrice: si.unit_price,
        total: si.total,
      })),
      subtotal,
      taxAmount,
      discountAmount,
      totalAmount,
      paymentMethod: payment_method,
      amountPaid: saleData.amount_paid,
      changeAmount: saleData.change_amount,
      mpesaReference: mpesa_reference,
      companyName: companyData?.name || "Quantum POS",
      companyPhone: companyData?.phone,
      companyEmail: companyData?.email,
      pinNumber: companyData?.pin_number,
      branchName: branchData?.name || "Main Branch",
      branchAddress: branchData?.address,
      branchPhone: branchData?.phone,
      receiptHeader: receiptSettings.receipt_header || (companyData as any)?.receipt_header,
      receiptFooter: receiptSettings.receipt_footer || (companyData as any)?.receipt_footer,
      paperSize: receiptSettings.paper_size || "80mm",
      reprintCount: 0,
      isReprint: false,
    }

    return NextResponse.json({
      success: true,
      sale: saleData,
      receipt: receiptData,
    })
  } catch (error: any) {
    console.error("Error in /api/pos/checkout:", error)
    return NextResponse.json({ error: error.message || "Failed to process checkout" }, { status: 500 })
  }
}
