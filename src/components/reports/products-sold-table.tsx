"use client"

import { useEffect, useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency } from "@/lib/utils"
import { ReceiptDialog, type ReceiptData } from "@/components/pos/receipt-dialog"
import { useAuth } from "@/hooks/use-auth"
import toast from "react-hot-toast"
import { resolveClientErrorMessage } from "@/lib/user-messages"
import {
  Search,
  RotateCw,
  Printer,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  Calendar,
  X,
  Copy,
  Check,
  Loader2,
  FileSpreadsheet,
} from "lucide-react"

interface ProductSoldItem {
  id: string
  saleId: string
  productId: string
  productName: string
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

interface SummaryData {
  totalUnits: number
  totalAmount: number
  totalItemCount: number
}

const TRANSACTION_BADGES: Record<string, { label: string; className: string }> = {
  cash: {
    label: "Cash",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800",
  },
  mpesa: {
    label: "M-Pesa",
    className: "bg-green-50 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800",
  },
  card: {
    label: "Card",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800",
  },
  credit: {
    label: "Credit",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800",
  },
  bank_transfer: {
    label: "Bank",
    className: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800",
  },
}

export function ProductsSoldTable() {
  const { company, branch } = useAuth()
  const [items, setItems] = useState<ProductSoldItem[]>([])
  const [summary, setSummary] = useState<SummaryData>({
    totalUnits: 0,
    totalAmount: 0,
    totalItemCount: 0,
  })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [paymentFilter, setPaymentFilter] = useState("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  // Receipt Dialog State
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null)
  const [copiedTicket, setCopiedTicket] = useState<string | null>(null)

  const fetchReport = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("page", page.toString())
      params.set("limit", "15")
      if (search.trim()) params.set("search", search.trim())
      if (paymentFilter !== "all") params.set("payment_method", paymentFilter)
      if (dateFrom) params.set("date_from", dateFrom)
      if (dateTo) params.set("date_to", dateTo)
      if (branch?.id) params.set("branch_id", branch.id)

      const res = await fetch(`/api/reports/products-sold?${params.toString()}`, {
        credentials: "same-origin",
      })

      if (!res.ok) {
        throw new Error(`Failed to load report (${res.status})`)
      }

      const data = await res.json()
      if (data.success) {
        setItems(data.items || [])
        setSummary(data.summary || { totalUnits: 0, totalAmount: 0, totalItemCount: 0 })
        setTotalPages(data.pagination?.totalPages || 1)
        setTotalCount(data.pagination?.total || 0)
      }
    } catch (err: any) {
      console.error("Products sold report error:", err)
      toast.error(resolveClientErrorMessage(err, "UNEXPECTED_ERROR"))
    } finally {
      setLoading(false)
    }
  }, [page, search, paymentFilter, dateFrom, dateTo, branch?.id])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  const handleCopyTicket = (ticket: string) => {
    navigator.clipboard.writeText(ticket).then(() => {
      setCopiedTicket(ticket)
      toast.success("Ticket reference copied")
      setTimeout(() => setCopiedTicket(null), 1500)
    })
  }

  const handleOpenReceipt = async (item: ProductSoldItem) => {
    // Construct receipt data for the item's sale
    const receiptData: ReceiptData = {
      invoiceNumber: item.invoiceNumber,
      ticketNumber: item.ticketRef,
      createdAt: item.rawDate,
      cashierName: item.cashier,
      customerName: "Walk-in Customer",
      items: [
        {
          id: item.productId,
          name: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.amount,
        },
      ],
      subtotal: item.amount,
      taxAmount: Math.round(item.amount * 0.16 * 100) / 100,
      totalAmount: item.amount,
      paymentMethod: item.transactionType,
      companyName: company?.name || "Quantum POS",
      companyPhone: company?.phone,
      companyEmail: company?.email,
      pinNumber: company?.pin_number,
      branchName: branch?.name || "Main Branch",
      branchAddress: branch?.address,
      branchPhone: branch?.phone,
      isReprint: true,
      reprintCount: 1,
      saleId: item.saleId,
    }

    setActiveReceipt(receiptData)
    setReceiptOpen(true)
  }

  const clearFilters = () => {
    setSearch("")
    setPaymentFilter("all")
    setDateFrom("")
    setDateTo("")
    setPage(1)
  }

  const hasFilters = Boolean(search || paymentFilter !== "all" || dateFrom || dateTo)

  return (
    <div className="space-y-4">
      {/* 1. Summary Header Card matching Reference POS layout */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-card border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <PackageCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-foreground">
                Successful Products Sold
              </h2>
              <Badge className="bg-secondary text-secondary-foreground font-mono text-xs font-bold px-2 py-0.5">
                {summary.totalItemCount.toLocaleString()} items
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Total of{" "}
              <span className="font-bold text-foreground">
                {summary.totalUnits.toLocaleString()}
              </span>{" "}
              units sold worth{" "}
              <span className="font-bold text-foreground">
                {formatCurrency(summary.totalAmount)}
              </span>{" "}
              across{" "}
              <span className="font-bold text-foreground">
                {summary.totalItemCount.toLocaleString()}
              </span>{" "}
              successful transaction item(s)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchReport}
            className="h-9 gap-1.5 text-xs"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* 2. Search & Filter Bar */}
      <Card className="shadow-xs border">
        <CardContent className="p-3 sm:p-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search product or ticket ref..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>

            {/* Payment Method Filter */}
            <Select
              value={paymentFilter}
              onValueChange={(val) => {
                setPaymentFilter(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Payment method" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Payment Types</SelectItem>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="mpesa">M-Pesa</SelectItem>
                <SelectItem value="card">Card</SelectItem>
                <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                <SelectItem value="credit">Credit</SelectItem>
              </SelectContent>
            </Select>

            {/* Date From */}
            <div className="relative">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  setPage(1)
                }}
                className="h-9 text-xs"
                title="Date From"
              />
            </div>

            {/* Date To & Clear */}
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  setPage(1)
                }}
                className="h-9 text-xs flex-1"
                title="Date To"
              />
              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
                  title="Clear Filters"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Products Sold Table matching reference POS */}
      <Card className="shadow-xs border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b text-muted-foreground font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-3 text-center">Qty</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-3 text-center">Type</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Time</th>
                <th className="py-3 px-3">Cashier</th>
                <th className="py-3 px-4">Ticket / Ref</th>
                <th className="py-3 px-3 text-center">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
                    <span>Loading products sold data...</span>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    <PackageCheck className="h-10 w-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm font-semibold">No successful product transactions found</p>
                    <p className="text-xs text-muted-foreground/80 mt-1">
                      {hasFilters ? "Try clearing or adjusting your filters" : "Transactions will appear here once items are sold at the POS"}
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const badgeCfg = TRANSACTION_BADGES[item.transactionType] || {
                    label: item.transactionType,
                    className: "bg-zinc-100 text-zinc-800 border-zinc-200",
                  }

                  return (
                    <tr
                      key={item.id}
                      className="group transition-colors hover:bg-muted/40"
                    >
                      {/* Product */}
                      <td className="py-3 px-4 font-medium text-foreground max-w-[200px] truncate">
                        <span className="block truncate font-semibold">
                          {item.productName}
                        </span>
                      </td>

                      {/* Quantity */}
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center justify-center rounded-md bg-secondary px-2 py-0.5 font-bold font-mono text-[11px] text-secondary-foreground">
                          {item.quantity}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-4 text-right font-bold font-mono text-foreground">
                        {formatCurrency(item.amount)}
                      </td>

                      {/* Transaction Type */}
                      <td className="py-3 px-3 text-center">
                        <Badge
                          className={`text-[10px] font-semibold uppercase px-1.5 py-0 border ${badgeCfg.className}`}
                        >
                          {badgeCfg.label}
                        </Badge>
                      </td>

                      {/* Date */}
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                        {item.date}
                      </td>

                      {/* Time */}
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap font-mono text-[11px]">
                        {item.time}
                      </td>

                      {/* Cashier */}
                      <td className="py-3 px-3 text-foreground font-medium whitespace-nowrap">
                        {item.cashier}
                      </td>

                      {/* Ticket / Ref */}
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.ticketRef}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyTicket(item.ticketRef)}
                            className="text-muted-foreground hover:text-foreground opacity-70 group-hover:opacity-100 transition-opacity"
                            title="Copy Ticket Ref"
                          >
                            {copiedTicket === item.ticketRef ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Receipt Action Button */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenReceipt(item)}
                          className="h-8 w-8 text-primary hover:bg-primary/10 hover:text-primary transition-colors"
                          title="Print / View Receipt"
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 sm:p-4 border-t bg-muted/20 text-xs">
            <span className="text-muted-foreground">
              Showing {(page - 1) * 15 + 1} to {Math.min(page * 15, totalCount)} of{" "}
              {totalCount.toLocaleString()} items
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="h-8 text-xs gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </Button>
              <span className="px-2 font-medium">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="h-8 text-xs gap-1"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* 4. Interactive Thermal Receipt Dialog with Reprint Support */}
      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        receipt={activeReceipt}
      />
    </div>
  )
}
