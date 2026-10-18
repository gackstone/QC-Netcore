import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-security"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET(request: Request) {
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

    const admin = getSupabaseAdmin()

    // 1. Resolve company
    const { data: userRecord } = await admin
      .from("users")
      .select("id, company_id, branch_id, role")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (!userRecord || !userRecord.company_id) {
      return NextResponse.json({ error: "Company not found" }, { status: 403 })
    }

    const companyId = userRecord.company_id

    // 2. Parse query parameters
    const url = new URL(request.url)
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10))
    const limit = Math.max(5, Math.min(100, parseInt(url.searchParams.get("limit") || "15", 10)))
    const search = (url.searchParams.get("search") || "").trim()
    const paymentMethod = url.searchParams.get("payment_method")
    const cashierId = url.searchParams.get("cashier_id")
    const dateFrom = url.searchParams.get("date_from")
    const dateTo = url.searchParams.get("date_to")
    const branchId = url.searchParams.get("branch_id") || userRecord.branch_id

    // Cashier role enforcement: cashiers can only view their own sales reports if restricted
    const effectiveCashierId = userRecord.role === "cashier" ? userRecord.id : cashierId

    // 3. Build query for completed sales with line items
    let salesQuery = admin
      .from("sales")
      .select(`
        id,
        invoice_number,
        ticket_number,
        payment_method,
        status,
        created_at,
        user_id,
        user:users(id, full_name, email),
        sale_items (
          id,
          product_id,
          product_name,
          quantity,
          unit_price,
          total,
          created_at
        )
      `)
      .eq("company_id", companyId)
      .eq("status", "completed")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })

    if (branchId) {
      salesQuery = salesQuery.eq("branch_id", branchId)
    }
    if (effectiveCashierId) {
      salesQuery = salesQuery.eq("user_id", effectiveCashierId)
    }
    if (paymentMethod && paymentMethod !== "all") {
      salesQuery = salesQuery.eq("payment_method", paymentMethod)
    }
    if (dateFrom) {
      salesQuery = salesQuery.gte("created_at", `${dateFrom}T00:00:00.000Z`)
    }
    if (dateTo) {
      salesQuery = salesQuery.lte("created_at", `${dateTo}T23:59:59.999Z`)
    }

    const { data: salesData, error: salesError } = await salesQuery

    if (salesError) {
      console.error("Sales query error:", salesError)
      return NextResponse.json({ error: "Failed to load sales data" }, { status: 500 })
    }

    // 4. Flatten line items with sale & cashier context
    type FlattenedItem = {
      id: string
      saleId: string
      productName: string
      productId: string
      quantity: number
      unitPrice: number
      amount: number
      transactionType: string
      rawDate: string
      date: string
      time: string
      cashier: string
      ticketRef: string
      invoiceNumber: string
    }

    const allItems: FlattenedItem[] = []

    for (const sale of salesData || []) {
      const cashierName =
        (sale as any).user?.full_name ||
        (sale as any).user?.email?.split("@")[0] ||
        "Staff"
      const ticketRef = (sale as any).ticket_number || (sale as any).invoice_number
      const saleDate = new Date(sale.created_at)

      const dateStr = saleDate.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
      const timeStr = saleDate.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })

      const items = (sale as any).sale_items || []
      for (const item of items) {
        allItems.push({
          id: item.id,
          saleId: sale.id,
          productId: item.product_id,
          productName: item.product_name,
          quantity: Number(item.quantity) || 1,
          unitPrice: Number(item.unit_price) || 0,
          amount: Number(item.total) || 0,
          transactionType: (sale.payment_method || "cash").toLowerCase(),
          rawDate: sale.created_at,
          date: dateStr,
          time: timeStr,
          cashier: cashierName,
          ticketRef,
          invoiceNumber: sale.invoice_number,
        })
      }
    }

    // 5. Apply in-memory search filter across product name and ticket reference
    let filteredItems = allItems
    if (search) {
      const lower = search.toLowerCase()
      filteredItems = allItems.filter(
        (i) =>
          i.productName.toLowerCase().includes(lower) ||
          i.ticketRef.toLowerCase().includes(lower) ||
          i.invoiceNumber.toLowerCase().includes(lower) ||
          i.cashier.toLowerCase().includes(lower)
      )
    }

    // 6. Compute exact server-side summary totals across all filtered items
    const totalUnits = filteredItems.reduce((sum, i) => sum + i.quantity, 0)
    const totalAmount = filteredItems.reduce((sum, i) => sum + i.amount, 0)
    const totalItemCount = filteredItems.length

    // 7. Paginate
    const total = filteredItems.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const offset = (page - 1) * limit
    const paginatedItems = filteredItems.slice(offset, offset + limit)

    return NextResponse.json({
      success: true,
      summary: {
        totalUnits,
        totalAmount,
        totalItemCount,
      },
      items: paginatedItems,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    })
  } catch (error: any) {
    console.error("Products Sold Report error:", error)
    return NextResponse.json(
      { error: error.message || "Failed to generate report" },
      { status: 500 }
    )
  }
}
