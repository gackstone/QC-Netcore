import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-security"
import { generateAtomicTicket } from "@/lib/ticketing"
import { TAX_RATE } from "@/lib/constants"
import type { ReceiptSettings } from "@/types"

const VALID_PAYMENT_METHODS = new Set([
  "cash",
  "mpesa",
  "card",
  "bank_transfer",
  "credit",
])

interface CheckoutCartItemInput {
  product_id?: string
  product_name?: string
  quantity?: number | string
  unit_price?: number | string
  cost_price?: number | string
  tax_rate?: number | string
  discount_amount?: number | string
  discount?: number | string
  total?: number | string
  product?: {
    id?: string
    name?: string
    unit_price?: number | string
    cost_price?: number | string
    tax_rate?: number | string
    track_stock?: boolean
  }
}

interface CheckoutRequestBody {
  branch_id?: string | null
  sale_id?: string | null
  items?: CheckoutCartItemInput[]
  payment_method?: string
  amount_paid?: number | string
  change_amount?: number | string
  discount_amount?: number | string
  customer_id?: string | null
  notes?: string | null
  mpesa_reference?: string | null
  idempotency_key?: string | null
}

interface DbProductRow {
  id: string
  name: string
  unit_price: number
  cost_price: number | null
  tax_rate: number | null
  track_stock: boolean | null
  is_active: boolean | null
  deleted_at: string | null
}

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100
}

function buildIdempotencyNoteTag(idempotencyKey: string): string {
  return `[IDEMP:${idempotencyKey}]`
}

function stripIdempotencyNoteTag(notes: string | null | undefined): string | null {
  if (!notes) return null
  const cleaned = notes.replace(/\s*\[IDEMP:[^\]]+\]/g, "").trim()
  return cleaned.length > 0 ? cleaned : null
}

function buildReceiptPayload({
  saleData,
  saleItems,
  userRecord,
  customerData,
  companyData,
  branchData,
  receiptSettings,
  ticketNumber,
}: {
  saleData: Record<string, unknown>
  saleItems: Array<Record<string, unknown>>
  userRecord: Record<string, unknown> | null
  customerData: Record<string, unknown> | null
  companyData: Record<string, unknown> | null
  branchData: Record<string, unknown> | null
  receiptSettings: ReceiptSettings
  ticketNumber: string
}) {
  const effectiveTicket =
    (saleData.ticket_number as string) ||
    ticketNumber ||
    (saleData.invoice_number as string)

  return {
    saleId: saleData.id as string,
    invoiceNumber: saleData.invoice_number as string,
    ticketNumber: effectiveTicket,
    createdAt: saleData.created_at as string,
    cashierName:
      (userRecord?.full_name as string) ||
      (userRecord?.email as string) ||
      "Staff",
    customerName:
      (customerData?.full_name as string) || "Walk-in Customer",
    items: saleItems.map((si) => ({
      id: si.product_id as string,
      name: (si.product_name as string) || "Item",
      quantity: Number(si.quantity) || 1,
      unitPrice: Number(si.unit_price) || 0,
      total: Number(si.total) || 0,
    })),
    subtotal: Number(saleData.subtotal) || 0,
    taxAmount: Number(saleData.tax_amount) || 0,
    discountAmount: Number(saleData.discount_amount) || 0,
    totalAmount: Number(saleData.total_amount) || 0,
    paymentMethod: saleData.payment_method as string,
    amountPaid: Number(saleData.amount_paid) || 0,
    changeAmount: Number(saleData.change_amount) || 0,
    mpesaReference: (saleData.mpesa_reference as string) || null,
    companyName: (companyData?.name as string) || "Quantum POS",
    companyPhone: (companyData?.phone as string) || null,
    companyEmail: (companyData?.email as string) || null,
    pinNumber:
      (companyData?.pin_number as string) ||
      (companyData?.tax_number as string) ||
      null,
    branchName: (branchData?.name as string) || "Main Branch",
    branchAddress: (branchData?.address as string) || null,
    branchPhone: (branchData?.phone as string) || null,
    receiptHeader:
      receiptSettings.receipt_header ||
      (companyData?.receipt_header as string) ||
      null,
    receiptFooter:
      receiptSettings.receipt_footer ||
      (companyData?.receipt_footer as string) ||
      null,
    paperSize: receiptSettings.paper_size || "80mm",
    reprintCount: Number(saleData.reprint_count) || 0,
    isReprint: false,
  }
}

export async function POST(request: Request) {
  try {
    let userId: string | null = null

    // 1. Resolve user ID from Supabase SSR
    try {
      const supabase = await createServerSupabaseClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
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

    let body: CheckoutRequestBody
    try {
      body = (await request.json()) as CheckoutRequestBody
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload" },
        { status: 400 }
      )
    }

    const {
      branch_id,
      sale_id = null,
      items,
      payment_method = "cash",
      amount_paid = 0,
      discount_amount: rawCartDiscount = 0,
      customer_id = null,
      notes = null,
      mpesa_reference = null,
      idempotency_key = null,
    } = body || {}

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 })
    }

    const normalizedPaymentMethod = String(payment_method || "cash")
      .trim()
      .toLowerCase()
    if (!VALID_PAYMENT_METHODS.has(normalizedPaymentMethod)) {
      return NextResponse.json(
        { error: `Invalid payment method: ${payment_method}` },
        { status: 400 }
      )
    }

    const cleanIdempotencyKey =
      typeof idempotency_key === "string" && idempotency_key.trim().length > 0
        ? idempotency_key.trim().slice(0, 128)
        : null

    const admin = getSupabaseAdmin()

    // 3. Fetch user and company context
    const { data: userRecord, error: userErr } = await admin
      .from("users")
      .select("id, full_name, email, role, company_id, branch_id")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (userErr || !userRecord || !userRecord.company_id) {
      return NextResponse.json(
        { error: "User or business profile not found" },
        { status: 403 }
      )
    }

    const companyId = userRecord.company_id
    const effectiveBranchId = branch_id || userRecord.branch_id

    if (!effectiveBranchId) {
      return NextResponse.json(
        { error: "Branch context is required to complete a sale" },
        { status: 400 }
      )
    }

    // 4. Fetch company, branch, and customer settings in parallel
    const [compRes, branchRes, custRes] = await Promise.all([
      admin.from("companies").select("*").eq("id", companyId).maybeSingle(),
      admin
        .from("branches")
        .select("*")
        .eq("id", effectiveBranchId)
        .eq("company_id", companyId)
        .maybeSingle(),
      customer_id
        ? admin
            .from("customers")
            .select("id, full_name, phone")
            .eq("id", customer_id)
            .eq("company_id", companyId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    const companyData = (compRes.data as Record<string, unknown> | null) || null
    const branchData = (branchRes.data as Record<string, unknown> | null) || null
    const customerData = (custRes.data as Record<string, unknown> | null) || null

    const rawSettings =
      (companyData?.settings as Record<string, unknown>) || {}
    const storedReceiptSettings =
      (rawSettings.receipt_settings as ReceiptSettings | undefined) || undefined

    const receiptSettings: ReceiptSettings = storedReceiptSettings || {
      ticket_prefix: (rawSettings.ticket_prefix as string) || "TKT",
      date_format:
        (rawSettings.date_format as ReceiptSettings["date_format"]) ||
        "YYYYMMDD",
      include_time: Boolean(rawSettings.include_time ?? false),
      sequence_length: Number(rawSettings.sequence_length) || 4,
      paper_size:
        (rawSettings.paper_size as ReceiptSettings["paper_size"]) || "80mm",
      receipt_header:
        (companyData?.receipt_header as string) ||
        (rawSettings.receipt_header as string),
      receipt_footer:
        (companyData?.receipt_footer as string) ||
        (rawSettings.receipt_footer as string),
    }

    // 5. Idempotency Check: prevent duplicate sales on retry or double-click
    if (cleanIdempotencyKey) {
      let existingSale: Record<string, unknown> | null = null

      // 5a. Primary lookup via sales.idempotency_key column
      const { data: byColSale, error: byColErr } = await admin
        .from("sales")
        .select("*, sale_items(*)")
        .eq("company_id", companyId)
        .eq("idempotency_key", cleanIdempotencyKey)
        .maybeSingle()

      if (!byColErr && byColSale) {
        existingSale = byColSale as Record<string, unknown>
      } else if (byColErr) {
        // 5b. Schema-resilient fallback lookup if idempotency_key column is not yet migrated
        const idempTag = buildIdempotencyNoteTag(cleanIdempotencyKey)
        const { data: byNoteSale } = await admin
          .from("sales")
          .select("*, sale_items(*)")
          .eq("company_id", companyId)
          .ilike("notes", `%${idempTag}%`)
          .maybeSingle()

        if (byNoteSale) {
          existingSale = byNoteSale as Record<string, unknown>
        }
      }

      if (existingSale) {
        const existingItems = Array.isArray(existingSale.sale_items)
          ? (existingSale.sale_items as Array<Record<string, unknown>>)
          : []
        const effectiveTicket =
          (existingSale.ticket_number as string) ||
          (existingSale.invoice_number as string)
        const cleanNotes = stripIdempotencyNoteTag(
          existingSale.notes as string | null
        )
        const receipt = buildReceiptPayload({
          saleData: {
            ...existingSale,
            notes: cleanNotes,
          },
          saleItems: existingItems,
          userRecord: userRecord as Record<string, unknown>,
          customerData,
          companyData,
          branchData,
          receiptSettings,
          ticketNumber: effectiveTicket,
        })

        return NextResponse.json({
          success: true,
          sale: {
            ...existingSale,
            ticket_number: effectiveTicket,
            notes: cleanNotes,
          },
          receipt,
          isDuplicate: true,
          ticketNumber: effectiveTicket,
        })
      }
    }

    // 6. Validate cart items and fetch authoritative product prices from database
    const productIds: string[] = []
    for (const rawItem of items) {
      const pid = rawItem?.product_id || rawItem?.product?.id
      const qty = Number(rawItem?.quantity)
      if (!pid || typeof pid !== "string") {
        return NextResponse.json(
          { error: "Every cart item must have a valid product_id" },
          { status: 400 }
        )
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json(
          { error: "Item quantity must be a positive number" },
          { status: 400 }
        )
      }
      productIds.push(pid)
    }

    const uniqueProductIds = Array.from(new Set(productIds))
    const { data: dbProducts, error: prodErr } = await admin
      .from("products")
      .select(
        "id, name, unit_price, cost_price, tax_rate, track_stock, is_active, deleted_at"
      )
      .eq("company_id", companyId)
      .in("id", uniqueProductIds)

    if (prodErr) {
      console.error("Product validation query error:", prodErr)
      return NextResponse.json(
        { error: "Failed to validate cart products" },
        { status: 500 }
      )
    }

    const productMap = new Map<string, DbProductRow>()
    for (const p of (dbProducts || []) as DbProductRow[]) {
      if (!p.deleted_at) {
        productMap.set(p.id, p)
      }
    }

    for (const pid of uniqueProductIds) {
      if (!productMap.has(pid)) {
        return NextResponse.json(
          { error: "One or more products in cart were not found or are inactive" },
          { status: 400 }
        )
      }
    }

    // 7. Recompute line items and totals server-side (including 16% VAT)
    const companyTaxRate = Number(
      rawSettings.tax_rate ?? companyData?.tax_rate ?? TAX_RATE
    )
    const effectiveVatRate =
      Number.isFinite(companyTaxRate) && companyTaxRate >= 0
        ? companyTaxRate
        : TAX_RATE

    let computedSubtotal = 0
    let computedItemDiscounts = 0

    const normalizedItems = items.map((rawItem) => {
      const pid = (rawItem.product_id || rawItem.product?.id) as string
      const dbProduct = productMap.get(pid)!
      const quantity = Math.max(1, Math.round(Number(rawItem.quantity) || 1))
      const unitPrice = roundMoney(Number(dbProduct.unit_price))
      const costPrice = roundMoney(Number(dbProduct.cost_price || 0))
      const taxRate = roundMoney(
        Number(dbProduct.tax_rate ?? effectiveVatRate)
      )
      const itemDiscount = Math.max(
        0,
        roundMoney(Number(rawItem.discount_amount || rawItem.discount || 0))
      )
      const lineGross = roundMoney(unitPrice * quantity)
      const clampedItemDiscount = Math.min(itemDiscount, lineGross)
      const lineSubtotal = roundMoney(lineGross - clampedItemDiscount)
      const lineTaxAmount = roundMoney(lineSubtotal * (effectiveVatRate / 100))

      computedSubtotal = roundMoney(computedSubtotal + lineSubtotal)
      computedItemDiscounts = roundMoney(
        computedItemDiscounts + clampedItemDiscount
      )

      return {
        product_id: dbProduct.id,
        product_name: dbProduct.name || rawItem.product_name || "Item",
        quantity,
        unit_price: unitPrice,
        cost_price: costPrice,
        tax_rate: taxRate,
        tax_amount: lineTaxAmount,
        discount_rate: 0,
        discount_amount: clampedItemDiscount,
        total: lineSubtotal,
        track_stock: dbProduct.track_stock ?? true,
      }
    })

    const cartLevelDiscount = Math.max(0, roundMoney(Number(rawCartDiscount) || 0))
    const subtotal = computedSubtotal
    const taxAmount = roundMoney(subtotal * (effectiveVatRate / 100))
    const discountAmount = roundMoney(computedItemDiscounts + cartLevelDiscount)
    const totalAmount = Math.max(
      0,
      roundMoney(subtotal + taxAmount - cartLevelDiscount)
    )

    const parsedAmountPaid = roundMoney(Number(amount_paid) || 0)
    const effectiveAmountPaid =
      parsedAmountPaid >= totalAmount && parsedAmountPaid > 0
        ? parsedAmountPaid
        : totalAmount
    const effectiveChangeAmount = Math.max(
      0,
      roundMoney(effectiveAmountPaid - totalAmount)
    )

    // 8. Generate server-side atomic ticket number
    const ticketNumber = await generateAtomicTicket(
      companyId,
      effectiveBranchId,
      receiptSettings
    )

    // 9. Handle Pending Sale Completion (e.g., M-Pesa pending sale created before STK push)
    let saleData: Record<string, unknown> | null = null
    let usedFallbackInsert = false

    if (sale_id && typeof sale_id === "string") {
      const { data: pendingSale } = await admin
        .from("sales")
        .select("*")
        .eq("id", sale_id)
        .eq("company_id", companyId)
        .maybeSingle()

      if (pendingSale) {
        const updateFullPayload: Record<string, unknown> = {
          status: "completed",
          payment_method: normalizedPaymentMethod,
          ticket_number: ticketNumber,
          idempotency_key: cleanIdempotencyKey,
          subtotal,
          tax_amount: taxAmount,
          discount_amount: discountAmount,
          total_amount: totalAmount,
          amount_paid: effectiveAmountPaid,
          change_amount: effectiveChangeAmount,
          mpesa_reference: mpesa_reference || pendingSale.mpesa_reference || null,
          notes: notes || pendingSale.notes || null,
        }

        const { data: updatedFull, error: updateFullErr } = await admin
          .from("sales")
          .update(updateFullPayload)
          .eq("id", pendingSale.id)
          .select()
          .single()

        if (!updateFullErr && updatedFull) {
          saleData = updatedFull as Record<string, unknown>
        } else {
          usedFallbackInsert = true
          const fallbackNotes = [
            notes || pendingSale.notes || null,
            cleanIdempotencyKey
              ? buildIdempotencyNoteTag(cleanIdempotencyKey)
              : null,
          ]
            .filter(Boolean)
            .join(" ")

          const { data: updatedBase, error: updateBaseErr } = await admin
            .from("sales")
            .update({
              status: "completed",
              payment_method: normalizedPaymentMethod,
              subtotal,
              tax_amount: taxAmount,
              discount_amount: discountAmount,
              total_amount: totalAmount,
              amount_paid: effectiveAmountPaid,
              change_amount: effectiveChangeAmount,
              mpesa_reference:
                mpesa_reference || pendingSale.mpesa_reference || null,
              notes: fallbackNotes || null,
            })
            .eq("id", pendingSale.id)
            .select()
            .single()

          if (!updateBaseErr && updatedBase) {
            saleData = {
              ...(updatedBase as Record<string, unknown>),
              ticket_number: ticketNumber,
              idempotency_key: cleanIdempotencyKey,
            }
          }
        }
      }
    }

    // 10. Insert New Sale Record (with resilient fallback if migration 015/016 is not yet applied)
    if (!saleData) {
      const fullSalePayload: Record<string, unknown> = {
        company_id: companyId,
        branch_id: effectiveBranchId,
        user_id: userRecord.id,
        customer_id: customer_id || null,
        invoice_number: ticketNumber,
        ticket_number: ticketNumber,
        idempotency_key: cleanIdempotencyKey,
        reprint_count: 0,
        status: "completed",
        payment_method: normalizedPaymentMethod,
        subtotal,
        tax_amount: taxAmount,
        discount_amount: discountAmount,
        total_amount: totalAmount,
        amount_paid: effectiveAmountPaid,
        change_amount: effectiveChangeAmount,
        mpesa_reference: mpesa_reference || null,
        notes: notes || null,
      }

      const { data: insertedFull, error: fullSaleErr } = await admin
        .from("sales")
        .insert(fullSalePayload)
        .select()
        .single()

      if (!fullSaleErr && insertedFull) {
        saleData = insertedFull as Record<string, unknown>
      } else if (fullSaleErr) {
        // Check if unique constraint violation on idempotency_key (race condition on concurrent retry)
        if (fullSaleErr.code === "23505" && cleanIdempotencyKey) {
          const { data: concurrentSale } = await admin
            .from("sales")
            .select("*, sale_items(*)")
            .eq("company_id", companyId)
            .eq("idempotency_key", cleanIdempotencyKey)
            .maybeSingle()

          if (concurrentSale) {
            const concObj = concurrentSale as Record<string, unknown>
            const effectiveTicket =
              (concObj.ticket_number as string) ||
              (concObj.invoice_number as string)
            const receipt = buildReceiptPayload({
              saleData: concObj,
              saleItems: Array.isArray(concObj.sale_items)
                ? (concObj.sale_items as Array<Record<string, unknown>>)
                : [],
              userRecord: userRecord as Record<string, unknown>,
              customerData,
              companyData,
              branchData,
              receiptSettings,
              ticketNumber: effectiveTicket,
            })
            return NextResponse.json({
              success: true,
              sale: concObj,
              receipt,
              isDuplicate: true,
              ticketNumber: effectiveTicket,
            })
          }
        }

        // Check if error is due to missing columns in PostgREST schema cache (PGRST204 / 42703)
        const isMissingColumnError =
          fullSaleErr.code === "PGRST204" ||
          fullSaleErr.code === "42703" ||
          (fullSaleErr.message &&
            (fullSaleErr.message.includes("schema cache") ||
              fullSaleErr.message.includes("idempotency_key") ||
              fullSaleErr.message.includes("ticket_number") ||
              fullSaleErr.message.includes("reprint_count")))

        if (isMissingColumnError) {
          usedFallbackInsert = true
          const fallbackNotes = [
            notes || null,
            cleanIdempotencyKey
              ? buildIdempotencyNoteTag(cleanIdempotencyKey)
              : null,
          ]
            .filter(Boolean)
            .join(" ")

          const baseSalePayload: Record<string, unknown> = {
            company_id: companyId,
            branch_id: effectiveBranchId,
            user_id: userRecord.id,
            customer_id: customer_id || null,
            invoice_number: ticketNumber,
            status: "completed",
            payment_method: normalizedPaymentMethod,
            subtotal,
            tax_amount: taxAmount,
            discount_amount: discountAmount,
            total_amount: totalAmount,
            amount_paid: effectiveAmountPaid,
            change_amount: effectiveChangeAmount,
            mpesa_reference: mpesa_reference || null,
            notes: fallbackNotes || null,
          }

          let { data: insertedBase, error: baseSaleErr } = await admin
            .from("sales")
            .insert(baseSalePayload)
            .select()
            .single()

          // Handle rare invoice_number collision on retry
          if (baseSaleErr && baseSaleErr.code === "23505") {
            const uniqueTicket = `${ticketNumber}-${Date.now().toString().slice(-4)}`
            baseSalePayload.invoice_number = uniqueTicket
            const retryRes = await admin
              .from("sales")
              .insert(baseSalePayload)
              .select()
              .single()
            insertedBase = retryRes.data
            baseSaleErr = retryRes.error
          }

          if (baseSaleErr || !insertedBase) {
            console.error("Fallback sale insert error:", baseSaleErr)
            return NextResponse.json(
              { error: "Unable to record sale at this time. Please try again." },
              { status: 500 }
            )
          }

          const baseObj = insertedBase as Record<string, unknown>
          saleData = {
            ...baseObj,
            ticket_number: baseObj.invoice_number,
            idempotency_key: cleanIdempotencyKey,
            reprint_count: 0,
          }
        } else {
          console.error("Sale insert error:", fullSaleErr)
          return NextResponse.json(
            { error: "Unable to record sale at this time. Please try again." },
            { status: 500 }
          )
        }
      }
    }

    if (!saleData) {
      return NextResponse.json(
        { error: "Unable to record sale at this time. Please try again." },
        { status: 500 }
      )
    }

    const saleIdStr = saleData.id as string

    // 11. Insert Sale Items (skip if already inserted for a pending sale)
    const { data: existingSaleItems } = await admin
      .from("sale_items")
      .select("id")
      .eq("sale_id", saleIdStr)
      .limit(1)

    const saleItemsPayload = normalizedItems.map((i) => ({
      company_id: companyId,
      sale_id: saleIdStr,
      product_id: i.product_id,
      product_name: i.product_name,
      quantity: i.quantity,
      unit_price: i.unit_price,
      cost_price: i.cost_price,
      tax_rate: i.tax_rate,
      tax_amount: i.tax_amount,
      discount_rate: i.discount_rate,
      discount_amount: i.discount_amount,
      total: i.total,
    }))

    if (!existingSaleItems || existingSaleItems.length === 0) {
      const { error: itemsError } = await admin
        .from("sale_items")
        .insert(saleItemsPayload)

      if (itemsError) {
        console.error("Sale items insert error:", itemsError)
        // Compensating rollback so no orphan sale is left without line items
        await admin.from("sales").delete().eq("id", saleData.id)
        return NextResponse.json(
          { error: "Failed to record sale items. Transaction was rolled back." },
          { status: 500 }
        )
      }
    }

    // 12. Stock movement adjustments (batch insert)
    const stockMovementsToInsert = normalizedItems
      .filter((item) => item.track_stock && item.product_id && effectiveBranchId)
      .map((item) => ({
        company_id: companyId,
        branch_id: effectiveBranchId,
        product_id: item.product_id,
        type: "sale" as const,
        quantity: -Math.abs(item.quantity),
        reference_type: "sale",
        reference_id: saleIdStr,
        performed_by: userRecord.id,
      }))

    if (stockMovementsToInsert.length > 0) {
      const { error: stockErr } = await admin
        .from("stock_movements")
        .insert(stockMovementsToInsert)
      if (stockErr) {
        console.error("Stock movement insert warning:", stockErr)
      }
    }

    // 13. Update customer balance if credit sale
    if (normalizedPaymentMethod === "credit" && customer_id) {
      try {
        const { data: custBalanceRow } = await admin
          .from("customers")
          .select("current_balance")
          .eq("id", customer_id)
          .eq("company_id", companyId)
          .maybeSingle()

        if (custBalanceRow) {
          const nextBalance = roundMoney(
            Number(custBalanceRow.current_balance || 0) + totalAmount
          )
          await admin
            .from("customers")
            .update({ current_balance: nextBalance })
            .eq("id", customer_id)
            .eq("company_id", companyId)
        }
      } catch (custErr) {
        console.error("Customer credit balance update warning:", custErr)
      }
    }

    // 14. Construct standardized Receipt payload
    const effectiveTicketNumber =
      (saleData.ticket_number as string) ||
      ticketNumber ||
      (saleData.invoice_number as string)

    const sanitizedSale = {
      ...saleData,
      ticket_number: effectiveTicketNumber,
      notes: usedFallbackInsert
        ? stripIdempotencyNoteTag(saleData.notes as string | null)
        : saleData.notes,
    }

    const receiptData = buildReceiptPayload({
      saleData: sanitizedSale,
      saleItems: saleItemsPayload,
      userRecord: userRecord as Record<string, unknown>,
      customerData,
      companyData,
      branchData,
      receiptSettings,
      ticketNumber: effectiveTicketNumber,
    })

    return NextResponse.json({
      success: true,
      sale: sanitizedSale,
      receipt: receiptData,
      ticketNumber: effectiveTicketNumber,
    })
  } catch (error: unknown) {
    console.error("Error in /api/pos/checkout:", error)
    return NextResponse.json(
      { error: "An unexpected error occurred while processing checkout" },
      { status: 500 }
    )
  }
}
