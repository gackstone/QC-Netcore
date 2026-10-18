"use client"

import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import {
  Printer,
  Download,
  CheckCircle,
  Receipt,
  Copy,
  Check,
  Share2,
  FileText,
} from "lucide-react"
import toast from "react-hot-toast"

export interface ReceiptItem {
  id?: string
  name: string
  quantity: number
  unitPrice: number
  total: number
}

export interface ReceiptData {
  invoiceNumber: string
  ticketNumber?: string | null
  createdAt: string | Date
  cashierName?: string | null
  customerName?: string | null
  items: ReceiptItem[]
  subtotal: number
  taxAmount: number
  discountAmount?: number | null
  totalAmount: number
  paymentMethod: string
  amountPaid?: number | null
  changeAmount?: number | null
  mpesaReference?: string | null
  companyName?: string | null
  companyPhone?: string | null
  companyEmail?: string | null
  pinNumber?: string | null
  branchName?: string | null
  branchAddress?: string | null
  branchPhone?: string | null
  receiptHeader?: string | null
  receiptFooter?: string | null
  paperSize?: "58mm" | "80mm" | "A4"
  isReprint?: boolean
  reprintCount?: number
  saleId?: string
}

interface ReceiptDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  receipt: ReceiptData | null
  onNewSale?: () => void
}

export function ReceiptDialog({
  open,
  onOpenChange,
  receipt,
  onNewSale,
}: ReceiptDialogProps) {
  const [copied, setCopied] = React.useState(false)
  const [selectedPaperSize, setSelectedPaperSize] = React.useState<"58mm" | "80mm" | "A4">("80mm")

  React.useEffect(() => {
    if (receipt?.paperSize) {
      setSelectedPaperSize(receipt.paperSize)
    }
  }, [receipt?.paperSize])

  if (!receipt) return null

  const isReprint = Boolean(receipt.isReprint || (receipt.reprintCount && receipt.reprintCount > 0))
  const ticketRef = receipt.ticketNumber || receipt.invoiceNumber.replace(/^INV-/, "TKT-")
  const displayDate = receipt.createdAt ? formatDateTime(receipt.createdAt) : ""

  const handlePrint = async () => {
    // If reprinting, notify backend audit log
    if (isReprint && receipt.saleId) {
      try {
        await fetch("/api/receipts/reprint", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sale_id: receipt.saleId,
            ticket_number: ticketRef,
            reason: "Receipt Reprint",
          }),
        })
      } catch {
        // Continue print regardless of audit network response
      }
    }
    window.print()
  }

  const handleDownloadText = () => {
    const store = receipt.companyName || "Quantum POS"
    const branch = receipt.branchName || "Main Branch"
    const lines = [
      "================================",
      isReprint ? "       *** REPRINT ***          " : "",
      `        ${store.toUpperCase()}        `,
      `        ${branch}        `,
      receipt.pinNumber ? `  PIN / TAX: ${receipt.pinNumber}` : "",
      receipt.branchAddress ? `  ${receipt.branchAddress}` : "",
      receipt.branchPhone ? `  Tel: ${receipt.branchPhone}` : "",
      "================================",
      `Ticket Ref : ${ticketRef}`,
      `Invoice    : ${receipt.invoiceNumber}`,
      `Date       : ${new Date(receipt.createdAt).toLocaleString()}`,
      `Cashier    : ${receipt.cashierName || "Staff"}`,
      `Customer   : ${receipt.customerName || "Walk-in"}`,
      "--------------------------------",
      "Item            Qty   Price    Total",
      "--------------------------------",
      ...receipt.items.map(
        (i) =>
          `${i.name.slice(0, 14).padEnd(15)} ${i.quantity
            .toString()
            .padStart(3)}  ${i.unitPrice.toFixed(0).padStart(6)} ${i.total
            .toFixed(0)
            .padStart(7)}`
      ),
      "--------------------------------",
      `Subtotal:        KES ${receipt.subtotal.toFixed(2)}`,
      receipt.taxAmount > 0 ? `Tax (16% VAT):   KES ${receipt.taxAmount.toFixed(2)}` : "",
      receipt.discountAmount && receipt.discountAmount > 0
        ? `Discount:       -KES ${receipt.discountAmount.toFixed(2)}`
        : "",
      `TOTAL:           KES ${receipt.totalAmount.toFixed(2)}`,
      "--------------------------------",
      `Payment:         ${receipt.paymentMethod.toUpperCase()}`,
      receipt.amountPaid ? `Paid:            KES ${receipt.amountPaid.toFixed(2)}` : "",
      receipt.changeAmount && receipt.changeAmount > 0
        ? `Change:          KES ${receipt.changeAmount.toFixed(2)}`
        : "",
      receipt.mpesaReference ? `M-PESA REF:      ${receipt.mpesaReference}` : "",
      "================================",
      receipt.receiptFooter || "Thank you for shopping with us! Karibu tena.",
      isReprint ? `Reprint #${receipt.reprintCount || 1}` : "",
      "================================",
    ]
      .filter(Boolean)
      .join("\n")

    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Receipt-${ticketRef}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success("Receipt downloaded!")
  }

  const handleShareWhatsApp = () => {
    const summary = `🧾 *${receipt.companyName || "Quantum POS"} Receipt*\n` +
      `Ticket: *${ticketRef}*\n` +
      `Date: ${new Date(receipt.createdAt).toLocaleDateString()}\n` +
      `Total: *${formatCurrency(receipt.totalAmount)}*\n` +
      `Items: ${receipt.items.map((i) => `${i.name} (x${i.quantity})`).join(", ")}\n` +
      `Thank you for your business!`

    const url = `https://wa.me/?text=${encodeURIComponent(summary)}`
    window.open(url, "_blank")
  }

  const handleCopyDetails = () => {
    const text = `Ticket: ${ticketRef} • Total: ${formatCurrency(receipt.totalAmount)} • Date: ${new Date(receipt.createdAt).toLocaleDateString()}`
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      toast.success("Ticket details copied to clipboard")
      setTimeout(() => setCopied(false), 2000)
    })
  }

  // Paper width styles
  const paperWidthClass =
    selectedPaperSize === "58mm"
      ? "max-w-[280px] text-[11px]"
      : selectedPaperSize === "A4"
      ? "max-w-[580px] text-sm"
      : "max-w-[340px] text-xs"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden bg-background border border-border shadow-2xl">
        <DialogHeader className="p-4 sm:p-5 pb-2 text-left">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <span>Order Ticket & Receipt</span>
                  {isReprint && (
                    <span className="rounded bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-400">
                      REPRINT
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs font-mono">
                  {ticketRef}
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Paper Size Selector */}
              <div className="flex rounded-lg border border-border bg-muted p-0.5 text-[11px]">
                {(["58mm", "80mm", "A4"] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedPaperSize(size)}
                    className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                      selectedPaperSize === size
                        ? "bg-background text-foreground shadow-xs font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>

              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                PAID
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Printable Thermal Receipt Container */}
        <div className="p-4 sm:p-5 max-h-[62vh] overflow-y-auto bg-muted/20">
          <div
            id="printable-receipt"
            className={`receipt-thermal mx-auto bg-white text-zinc-950 p-5 rounded-xl border border-zinc-200 shadow-sm font-mono select-text ${paperWidthClass}`}
          >
            {/* Reprint Watermark Banner */}
            {isReprint && (
              <div className="mb-2 py-1 bg-amber-100 border border-dashed border-amber-400 text-center font-black text-amber-900 tracking-widest text-[11px] uppercase">
                *** DUPLICATE / REPRINT ***
              </div>
            )}

            {/* Header: Company & Branch */}
            <div className="text-center pb-3 border-b border-dashed border-zinc-300">
              <h2 className="text-base font-black tracking-tight uppercase text-zinc-900">
                {receipt.companyName || "Quantum POS"}
              </h2>
              <p className="text-[11px] font-semibold text-zinc-700">
                {receipt.branchName || "Main Store"}
              </p>
              {receipt.pinNumber && (
                <p className="text-[10px] text-zinc-600 font-medium">
                  KRA PIN: {receipt.pinNumber}
                </p>
              )}
              {receipt.branchAddress && (
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {receipt.branchAddress}
                </p>
              )}
              {receipt.branchPhone && (
                <p className="text-[10px] text-zinc-500">
                  Tel: {receipt.branchPhone}
                </p>
              )}
              {receipt.receiptHeader && (
                <p className="text-[10px] italic text-zinc-600 mt-1">
                  {receipt.receiptHeader}
                </p>
              )}
            </div>

            {/* Ticket & Transaction Metadata */}
            <div className="py-2.5 border-b border-dashed border-zinc-300 space-y-1 text-[11px]">
              <div className="flex justify-between font-bold text-zinc-900">
                <span>TICKET / REF:</span>
                <span className="font-extrabold text-zinc-950 tracking-wider">
                  {ticketRef}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Date & Time:</span>
                <span>{displayDate}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Cashier:</span>
                <span className="font-medium text-zinc-900">
                  {receipt.cashierName || "Staff"}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Customer:</span>
                <span>{receipt.customerName || "Walk-in Customer"}</span>
              </div>
            </div>

            {/* Line Items */}
            <div className="py-2.5 border-b border-dashed border-zinc-300">
              <div className="flex justify-between font-bold text-[10px] uppercase text-zinc-500 pb-1">
                <span className="w-1/2">Item</span>
                <span className="w-1/6 text-center">Qty</span>
                <span className="w-1/3 text-right">Total</span>
              </div>
              <div className="divide-y divide-zinc-100">
                {receipt.items.map((item, idx) => (
                  <div key={idx} className="py-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="w-1/2 font-semibold text-zinc-900 truncate">
                        {item.name}
                      </span>
                      <span className="w-1/6 text-center text-zinc-600 font-medium">
                        x{item.quantity}
                      </span>
                      <span className="w-1/3 text-right font-bold text-zinc-900">
                        {formatCurrency(item.total)}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      @{formatCurrency(item.unitPrice)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Financial Summary */}
            <div className="py-2.5 border-b border-dashed border-zinc-300 space-y-1 text-[11px]">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span>{formatCurrency(receipt.subtotal)}</span>
              </div>
              {receipt.taxAmount > 0 && (
                <div className="flex justify-between text-zinc-600">
                  <span>VAT / Tax (16%)</span>
                  <span>{formatCurrency(receipt.taxAmount)}</span>
                </div>
              )}
              {Boolean(receipt.discountAmount && receipt.discountAmount > 0) && (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount</span>
                  <span>-{formatCurrency(receipt.discountAmount!)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-zinc-950 pt-1.5 border-t border-zinc-300">
                <span>TOTAL AMOUNT</span>
                <span className="text-base">{formatCurrency(receipt.totalAmount)}</span>
              </div>
            </div>

            {/* Payment Info */}
            <div className="py-2.5 border-b border-dashed border-zinc-300 space-y-1 text-[11px]">
              <div className="flex justify-between text-zinc-700 font-semibold">
                <span>Payment Method</span>
                <span className="uppercase font-bold">{receipt.paymentMethod}</span>
              </div>
              {receipt.amountPaid && receipt.amountPaid > 0 ? (
                <div className="flex justify-between text-zinc-600">
                  <span>Amount Tendered</span>
                  <span>{formatCurrency(receipt.amountPaid)}</span>
                </div>
              ) : null}
              {Boolean(receipt.changeAmount && receipt.changeAmount > 0) && (
                <div className="flex justify-between text-zinc-600">
                  <span>Change Given</span>
                  <span>{formatCurrency(receipt.changeAmount!)}</span>
                </div>
              )}
              {receipt.mpesaReference && (
                <div className="flex justify-between text-zinc-900 font-bold bg-zinc-100 p-1.5 rounded mt-1">
                  <span>M-PESA REF:</span>
                  <span className="tracking-wider">{receipt.mpesaReference}</span>
                </div>
              )}
            </div>

            {/* Footer Notice & Barcode Stub */}
            <div className="pt-3 text-center text-[10px] text-zinc-500 space-y-1">
              <p className="font-medium text-zinc-700">
                {receipt.receiptFooter || "Thank you for shopping with us! Karibu tena."}
              </p>
              <p className="text-[9px] text-zinc-400">
                Verified POS Ticket • {ticketRef}
              </p>
              {isReprint && (
                <p className="text-[9px] font-bold text-amber-700">
                  REPRINT #{receipt.reprintCount || 1} • {new Date().toLocaleTimeString()}
                </p>
              )}
              {/* Visual simulated thermal barcode */}
              <div className="pt-2 flex flex-col items-center justify-center">
                <div className="font-mono text-xs tracking-[6px] text-zinc-800 select-all font-bold">
                  ||| | |||| | ||||| || | |||
                </div>
                <span className="text-[9px] text-zinc-400 mt-0.5">
                  {ticketRef}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Action Footer */}
        <div className="p-4 sm:p-5 border-t border-border bg-muted/40 flex flex-col sm:flex-row items-center gap-2.5 justify-between">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadText}
              className="flex-1 sm:flex-initial min-h-[40px] text-xs gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleShareWhatsApp}
              className="flex-1 sm:flex-initial min-h-[40px] text-xs gap-1.5 text-emerald-600 hover:text-emerald-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyDetails}
              className="flex-1 sm:flex-initial min-h-[40px] text-xs gap-1.5"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </Button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              onClick={handlePrint}
              className="flex-1 sm:flex-initial min-h-[40px] text-xs font-semibold gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 shadow-sm"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{isReprint ? "Reprint Receipt" : "Print Receipt"}</span>
            </Button>
            {onNewSale && (
              <Button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onNewSale()
                }}
                className="flex-1 sm:flex-initial min-h-[40px] text-xs font-semibold gap-1.5 bg-gradient-to-r from-[#287cff] to-[#7c3cff] text-white hover:opacity-95 shadow-sm"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                <span>New Sale</span>
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
