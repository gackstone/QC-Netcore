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

    // 1. Resolve user ID from Supabase SSR
    try {
      const supabase = await createServerSupabaseClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.id) userId = user.id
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
    const { sale_id, ticket_number, reason = "Customer Request" } = body

    if (!sale_id && !ticket_number) {
      return NextResponse.json({ error: "sale_id or ticket_number required" }, { status: 400 })
    }

    const admin = getSupabaseAdmin()

    // 3. User verification & permission check
    const { data: userRecord } = await admin
      .from("users")
      .select("id, full_name, email, role, company_id")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (!userRecord || !userRecord.company_id) {
      return NextResponse.json({ error: "User not found" }, { status: 403 })
    }

    // 4. Query sale record within tenant
    let saleQuery = admin
      .from("sales")
      .select("*")
      .eq("company_id", userRecord.company_id)

    if (sale_id) {
      saleQuery = saleQuery.eq("id", sale_id)
    } else {
      saleQuery = saleQuery.eq("invoice_number", ticket_number)
    }

    let { data: saleData } = await saleQuery.maybeSingle()

    if (!saleData && !sale_id && ticket_number) {
      const { data: byTicket } = await admin
        .from("sales")
        .select("*")
        .eq("company_id", userRecord.company_id)
        .eq("ticket_number", ticket_number)
        .maybeSingle()
      saleData = byTicket
    }

    if (!saleData) {
      return NextResponse.json({ error: "Sale record not found" }, { status: 404 })
    }

    // Permission enforcement: Cashier can only reprint their own sales; Managers/Owners/Admins can reprint any
    if (userRecord.role === "cashier" && saleData.user_id !== userRecord.id) {
      return NextResponse.json(
        { error: "Permission denied: Cashiers can only reprint their own transactions" },
        { status: 403 }
      )
    }

    const nextReprintCount = (Number(saleData.reprint_count) || 0) + 1

    // 5. Update reprint_count on sale (ignore if column not yet migrated)
    try {
      await admin
        .from("sales")
        .update({ reprint_count: nextReprintCount })
        .eq("id", saleData.id)
    } catch {
      // Optional if column is not yet added
    }

    // 6. Record in audit_logs
    const clientIp = getClientIp(request)
    try {
      await admin.from("audit_logs").insert({
        company_id: userRecord.company_id,
        user_id: userRecord.id,
        table_name: "sales",
        record_id: saleData.id,
        action: "receipt_reprint",
        new_data: {
          ticket_number: saleData.ticket_number || saleData.invoice_number,
          reprint_count: nextReprintCount,
          reason,
          reprinted_by: userRecord.full_name || userRecord.email,
          timestamp: new Date().toISOString(),
        },
        ip_address: clientIp !== "127.0.0.1" ? clientIp : null,
      })
    } catch (e) {
      console.warn("Audit log insert warning:", e)
    }

    return NextResponse.json({
      success: true,
      saleId: saleData.id,
      ticketNumber: saleData.ticket_number || saleData.invoice_number,
      reprintCount: nextReprintCount,
      isReprint: true,
    })
  } catch (error: any) {
    console.error("Reprint API error:", error)
    return NextResponse.json({ error: error.message || "Failed to log reprint" }, { status: 500 })
  }
}
