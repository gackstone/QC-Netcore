import { generateAtomicTicket } from "@/lib/ticketing"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import type { ReceiptSettings } from "@/types"
import type { ReceiptData } from "@/components/pos/receipt-dialog"

// Server-side receipt builder for sales that completed outside the checkout
// route (M-Pesa pending sale finalized by the PayHero callback / status route).
// Mirrors the receipt payload shape produced by POST /api/pos/checkout.

export type ReceiptPayload = ReceiptData

function paperSizeOf(value: unknown): ReceiptData["paperSize"] {
  return value === "58mm" || value === "A4" ? value : "80mm"
}

function num(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

interface CompanySettings {
  receipt_settings?: ReceiptSettings | null
  ticket_prefix?: string
  date_format?: ReceiptSettings["date_format"]
  include_time?: boolean
  sequence_length?: number
  paper_size?: ReceiptSettings["paper_size"]
  receipt_header?: string
  receipt_footer?: string
}

interface CompanyRow {
  name?: string
  phone?: string
  email?: string
  pin_number?: string
  receipt_header?: string
  receipt_footer?: string
  settings?: CompanySettings | null
}

interface BranchRow {
  name?: string
  address?: string
  phone?: string
}

interface CashierRow {
  full_name?: string
  email?: string
}

interface CustomerRow {
  full_name?: string
}

interface SaleItemRow {
  product_id?: string
  product_name?: string
  quantity?: unknown
  unit_price?: unknown
  total?: unknown
}

export async function buildReceiptForSale(saleId: string): Promise<ReceiptPayload | null> {
  const admin = getSupabaseAdmin()

  const { data: sale } = await admin
    .from("sales")
    .select("*, sale_items(*)")
    .eq("id", saleId)
    .maybeSingle()

  if (!sale) return null

  const companyId: string = sale.company_id
  const branchId: string | null = sale.branch_id

  const [companyRes, branchRes, userRes, customerRes] = await Promise.all([
    admin.from("companies").select("*").eq("id", companyId).maybeSingle(),
    branchId
      ? admin.from("branches").select("*").eq("id", branchId).maybeSingle()
      : Promise.resolve({ data: null }),
    sale.user_id
      ? admin
          .from("users")
          .select("id, full_name, email")
          .eq("id", sale.user_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    sale.customer_id
      ? admin
          .from("customers")
          .select("id, full_name, phone")
          .eq("id", sale.customer_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const companyData = companyRes.data as CompanyRow | null
  const branchData = branchRes.data as BranchRow | null
  const userData = userRes.data as CashierRow | null
  const customerData = customerRes.data as CustomerRow | null

  const rawSettings = (companyData?.settings as CompanySettings | null) || {}
  const receiptSettings: ReceiptSettings = rawSettings.receipt_settings || {
    ticket_prefix: rawSettings.ticket_prefix || "TKT",
    date_format: rawSettings.date_format || "YYYYMMDD",
    include_time: rawSettings.include_time ?? false,
    sequence_length: rawSettings.sequence_length || 4,
    paper_size: rawSettings.paper_size || "80mm",
    receipt_header: companyData?.receipt_header || rawSettings.receipt_header,
    receipt_footer: companyData?.receipt_footer || rawSettings.receipt_footer,
  }

  // Pending M-Pesa sales are created client-side without a ticket number —
  // assign one now (server-side atomic) if missing.
  let ticketNumber: string | null = sale.ticket_number || null
  if (!ticketNumber) {
    try {
      ticketNumber = await generateAtomicTicket(
        companyId,
        branchId || "00000000-0000-0000-0000-000000000000",
        receiptSettings
      )
      await admin
        .from("sales")
        .update({ ticket_number: ticketNumber })
        .eq("id", sale.id)
        .is("ticket_number", null)
    } catch (err) {
      console.error("Failed to assign ticket number for receipt:", err)
      ticketNumber = sale.invoice_number || null
    }
  }

  const saleItems: SaleItemRow[] = Array.isArray(sale.sale_items) ? sale.sale_items : []

  return {
    invoiceNumber: sale.invoice_number || "",
    ticketNumber,
    createdAt: sale.created_at,
    cashierName: userData?.full_name || userData?.email || "Cashier",
    customerName: customerData?.full_name || "Walk-in Customer",
    items: saleItems.map((si) => ({
      id: si.product_id ?? undefined,
      name: si.product_name ?? "",
      quantity: num(si.quantity),
      unitPrice: num(si.unit_price),
      total: num(si.total),
    })),
    subtotal: num(sale.subtotal),
    taxAmount: num(sale.tax_amount),
    discountAmount: num(sale.discount_amount),
    totalAmount: num(sale.total_amount),
    paymentMethod: sale.payment_method,
    amountPaid: num(sale.amount_paid),
    changeAmount: num(sale.change_amount),
    mpesaReference: sale.mpesa_reference || null,
    companyName: companyData?.name || "Quantum POS",
    companyPhone: companyData?.phone,
    companyEmail: companyData?.email,
    pinNumber: companyData?.pin_number,
    branchName: branchData?.name || "Main Branch",
    branchAddress: branchData?.address,
    branchPhone: branchData?.phone,
    receiptHeader: receiptSettings.receipt_header || companyData?.receipt_header || null,
    receiptFooter: receiptSettings.receipt_footer || companyData?.receipt_footer || null,
    paperSize: paperSizeOf(receiptSettings.paper_size),
    reprintCount: num(sale.reprint_count),
    isReprint: false,
  }
}
