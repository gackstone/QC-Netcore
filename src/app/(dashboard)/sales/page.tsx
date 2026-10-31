"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn, formatCurrency, formatDateTime, formatDate } from "@/lib/utils"
import { PAYMENT_METHODS, ITEMS_PER_PAGE } from "@/lib/constants"
import type { Sale, SaleItem, Customer } from "@/types"
import { ReceiptDialog, type ReceiptData } from "@/components/pos/receipt-dialog"
import toast from "react-hot-toast"
import {
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
  Receipt,
  TrendingUp,
  DollarSign,
  Calendar,
  X,
  Loader2,
  Printer,
} from "lucide-react"

interface SaleWithDetails extends Sale {
  customers: Pick<Customer, "full_name" | "phone"> | null
  sale_items: SaleItem[]
}

const STATUS_CONFIG: Record<
  string,
  { label: string; className: string }
> = {
  pending: {
    label: "Pending",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  completed: {
    label: "Completed",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800",
  },
  refunded: {
    label: "Refunded",
    className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
  },
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  mpesa: "M-Pesa",
  card: "Card",
  bank_transfer: "Bank Transfer",
  credit: "Credit",
}

export default function SalesPage() {
  const { company, branch } = useAuth()
  const [sales, setSales] = useState<SaleWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [paymentFilter, setPaymentFilter] = useState<string>("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedSale, setSelectedSale] = useState<SaleWithDetails | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null)
  const [stats, setStats] = useState({
    totalSales: 0,
    averageSale: 0,
    todaySales: 0,
    totalTransactions: 0,
  })

  const handlePrintSaleReceipt = useCallback(
    (sale: SaleWithDetails) => {
      const receipt: ReceiptData = {
        invoiceNumber: sale.invoice_number,
        ticketNumber: sale.ticket_number || sale.invoice_number.replace(/^INV-/, "TKT-"),
        createdAt: sale.created_at,
        cashierName: "Staff",
        customerName: sale.customers?.full_name || "Walk-in Customer",
        items: (sale.sale_items || []).map((i) => ({
          name: i.product_name,
          quantity: i.quantity,
          unitPrice: i.unit_price,
          total: i.total,
        })),
        subtotal: sale.subtotal,
        taxAmount: sale.tax_amount,
        discountAmount: sale.discount_amount,
        totalAmount: sale.total_amount,
        paymentMethod: sale.payment_method,
        amountPaid: sale.amount_paid,
        changeAmount: sale.change_amount,
        mpesaReference: sale.mpesa_reference,
        companyName: company?.name,
        companyPhone: company?.phone,
        companyEmail: company?.email,
        branchName: branch?.name,
        branchAddress: branch?.address,
        branchPhone: branch?.phone,
        receiptHeader: (company as any)?.receipt_header,
        receiptFooter: (company as any)?.receipt_footer,
        isReprint: true,
        reprintCount: (sale.reprint_count || 0) + 1,
        saleId: sale.id,
      }
      setReceiptData(receipt)
      setReceiptOpen(true)
    },
    [company, branch]
  )

  const fetchSales = useCallback(async () => {
    if (!company?.id || !branch?.id) return
    setLoading(true)

    try {
      const supabase = createClient()
      let query = supabase
        .from("sales")
        .select(
          `
          *,
          customers (full_name, phone),
          sale_items (*)
        `,
          { count: "exact" }
        )
        .eq("company_id", company.id)
        .eq("branch_id", branch.id)
        .is("deleted_at", null)

      if (search) {
        query = query.ilike("invoice_number", `%${search}%`)
      }

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter)
      }

      if (paymentFilter !== "all") {
        query = query.eq("payment_method", paymentFilter)
      }

      if (dateFrom) {
        query = query.gte("created_at", new Date(dateFrom).toISOString())
      }

      if (dateTo) {
        const endDate = new Date(dateTo)
        endDate.setHours(23, 59, 59, 999)
        query = query.lte("created_at", endDate.toISOString())
      }

      const from = (page - 1) * ITEMS_PER_PAGE
      const to = from + ITEMS_PER_PAGE - 1

      const { data, error, count } = await query
        .order("created_at", { ascending: false })
        .range(from, to)

      if (error) throw error

      setSales((data as SaleWithDetails[]) || [])
      setTotalCount(count || 0)
    } catch (error) {
      toast.error("Failed to load sales")
      console.error(error)
    } finally {
      setLoading(false)
    }
  }, [company, branch, search, statusFilter, paymentFilter, dateFrom, dateTo, page])

  const fetchStats = useCallback(async () => {
    if (!company?.id || !branch?.id) return

    try {
      const supabase = createClient()

      const { data: allSales } = await supabase
        .from("sales")
        .select("total_amount, status, created_at")
        .eq("company_id", company.id)
        .eq("branch_id", branch.id)
        .is("deleted_at", null)
        .eq("status", "completed")

      if (!allSales) return

      const totalSales = allSales.reduce((sum, s) => sum + (s.total_amount || 0), 0)
      const totalTransactions = allSales.length
      const averageSale = totalTransactions > 0 ? totalSales / totalTransactions : 0

      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todaySales = allSales
        .filter((s) => new Date(s.created_at) >= today)
        .reduce((sum, s) => sum + (s.total_amount || 0), 0)

      setStats({ totalSales, averageSale, todaySales, totalTransactions })
    } catch (error) {
      console.error("Failed to load stats:", error)
    }
  }, [company, branch])

  useEffect(() => {
    fetchSales()
  }, [fetchSales])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    setPage(1)
  }, [search, statusFilter, paymentFilter, dateFrom, dateTo])

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE)

  const viewSaleDetail = (sale: SaleWithDetails) => {
    setSelectedSale(sale)
    setDetailOpen(true)
  }

  const clearFilters = () => {
    setSearch("")
    setStatusFilter("all")
    setPaymentFilter("all")
    setDateFrom("")
    setDateTo("")
  }

  const hasFilters = search || statusFilter !== "all" || paymentFilter !== "all" || dateFrom || dateTo

  return (
    <>
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Total Sales</p>
                  <p className="text-2xl font-bold">{formatCurrency(stats.totalSales)}</p>
                </div>
                <div className="rounded-lg bg-primary/10 p-2">
                  <DollarSign className="h-5 w-5 text-primary" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Transactions</p>
                  <p className="text-2xl font-bold">{stats.totalTransactions.toLocaleString()}</p>
                </div>
                <div className="rounded-lg bg-blue-500/10 p-2">
                  <Receipt className="h-5 w-5 text-blue-500" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Average Sale</p>
                  <p className="text-2xl font-bold">{formatCurrency(stats.averageSale)}</p>
                </div>
                <div className="rounded-lg bg-green-500/10 p-2">
                  <TrendingUp className="h-5 w-5 text-green-500" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Today&apos;s Sales</p>
                  <p className="text-2xl font-bold">{formatCurrency(stats.todaySales)}</p>
                </div>
                <div className="rounded-lg bg-purple-500/10 p-2">
                  <Calendar className="h-5 w-5 text-purple-500" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-lg">Transactions</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-auto">
                  <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search invoice #..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-9 w-full sm:w-[200px] pl-8 lg:w-[260px]"
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 flex-1 sm:flex-initial sm:w-[130px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                    <SelectItem value="refunded">Refunded</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                  <SelectTrigger className="h-9 flex-1 sm:flex-initial sm:w-[140px]">
                    <SelectValue placeholder="Payment" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Methods</SelectItem>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-9 flex-1 sm:flex-initial sm:w-[140px]"
                  placeholder="From"
                />
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-9 flex-1 sm:flex-initial sm:w-[140px]"
                  placeholder="To"
                />
                {hasFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearFilters}
                    className="h-8 px-2"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : sales.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Receipt className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <p className="text-sm font-medium text-muted-foreground">No sales found</p>
                <p className="mt-1 text-xs text-muted-foreground/70">
                  {hasFilters ? "Try adjusting your filters" : "Sales will appear here once transactions are made"}
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        <th className="pb-3 pr-4">Ticket / Ref</th>
                        <th className="pb-3 pr-4">Date</th>
                        <th className="pb-3 pr-4">Customer</th>
                        <th className="pb-3 pr-4 text-right">Items</th>
                        <th className="pb-3 pr-4 text-right">Total</th>
                        <th className="pb-3 pr-4">Payment</th>
                        <th className="pb-3 pr-4">Status</th>
                        <th className="pb-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {sales.map((sale) => {
                        const statusCfg = STATUS_CONFIG[sale.status] || STATUS_CONFIG.pending
                        const customerName = sale.customers
                          ? sale.customers.full_name || ""
                          : "Walk-in"
                        const itemCount = sale.sale_items?.length || 0

                        return (
                          <tr
                            key={sale.id}
                            className="group transition-colors hover:bg-muted/50"
                          >
                            <td className="whitespace-nowrap py-3 pr-4 font-medium">
                              <span className="font-mono font-bold text-foreground block">
                                {sale.ticket_number || sale.invoice_number}
                              </span>
                              {sale.ticket_number && (
                                <span className="font-mono text-[10px] text-muted-foreground block">
                                  {sale.invoice_number}
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-muted-foreground">
                              {formatDateTime(sale.created_at)}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4">{customerName}</td>
                            <td className="whitespace-nowrap py-3 pr-4 text-right text-muted-foreground">
                              {itemCount}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-right font-medium">
                              {formatCurrency(sale.total_amount)}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4">
                              <span className="text-muted-foreground">
                                {PAYMENT_LABELS[sale.payment_method] || sale.payment_method}
                              </span>
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4">
                              <Badge
                                className={cn("text-xs border", statusCfg.className)}
                              >
                                {statusCfg.label}
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                  title="Print Receipt / Ticket"
                                  onClick={() => handlePrintSaleReceipt(sale)}
                                >
                                  <Printer className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title="View Details"
                                  onClick={() => viewSaleDetail(sale)}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between border-t pt-4">
                    <p className="text-xs text-muted-foreground">
                      Showing {(page - 1) * ITEMS_PER_PAGE + 1} to{" "}
                      {Math.min(page * ITEMS_PER_PAGE, totalCount)} of {totalCount} sales
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="h-8"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        Page {page} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page === totalPages}
                        className="h-8"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Sale Details</DialogTitle>
            <DialogDescription>
              {selectedSale?.invoice_number} &middot; {selectedSale && formatDateTime(selectedSale.created_at)}
            </DialogDescription>
          </DialogHeader>

          {selectedSale && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Customer</p>
                  <p className="font-medium">
                    {selectedSale.customers
                      ? selectedSale.customers.full_name || ""
                      : "Walk-in"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Payment Method</p>
                  <p className="font-medium">
                    {PAYMENT_LABELS[selectedSale.payment_method] || selectedSale.payment_method}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <Badge
                    className={cn(
                      "text-xs border",
                      STATUS_CONFIG[selectedSale.status]?.className
                    )}
                  >
                    {STATUS_CONFIG[selectedSale.status]?.label || selectedSale.status}
                  </Badge>
                </div>
                {selectedSale.mpesa_reference && (
                  <div>
                    <p className="text-muted-foreground">M-Pesa Receipt</p>
                    <p className="font-medium">{selectedSale.mpesa_reference}</p>
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-3 text-sm font-medium">Line Items</h4>
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50 text-left text-xs font-medium uppercase text-muted-foreground">
                        <th className="px-3 py-2">Item</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Price</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {(selectedSale.sale_items || []).map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-medium">{item.product_name}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">{item.quantity}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {formatCurrency(item.unit_price)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium">
                            {formatCurrency(item.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2 border-t pt-4">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatCurrency(selectedSale.subtotal)}</span>
                </div>
                {selectedSale.tax_amount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Tax</span>
                    <span>{formatCurrency(selectedSale.tax_amount)}</span>
                  </div>
                )}
                {selectedSale.discount_amount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Discount</span>
                    <span className="text-red-600">-{formatCurrency(selectedSale.discount_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-2 text-sm font-semibold">
                  <span>Total</span>
                  <span>{formatCurrency(selectedSale.total_amount)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Amount Paid</span>
                  <span>{formatCurrency(selectedSale.amount_paid)}</span>
                </div>
                {selectedSale.change_amount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Change</span>
                    <span>{formatCurrency(selectedSale.change_amount)}</span>
                  </div>
                )}
              </div>

              {selectedSale.notes && (
                <div className="border-t pt-4">
                  <p className="text-xs text-muted-foreground">Notes</p>
                  <p className="mt-1 text-sm">{selectedSale.notes}</p>
                </div>
              )}

              <div className="border-t pt-4 flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDetailOpen(false)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setDetailOpen(false)
                    handlePrintSaleReceipt(selectedSale)
                  }}
                  className="gap-2 bg-gradient-to-r from-[#287cff] to-[#7c3cff] text-white hover:opacity-95"
                >
                  <Printer className="h-4 w-4" />
                  Print Receipt / Ticket
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        receipt={receiptData}
      />
    </>
  )
}
