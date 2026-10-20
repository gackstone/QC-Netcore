"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Activity,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  ArrowDownToLine,
} from "lucide-react"
import type { PaymentTransaction } from "@/types"

const PAGE_SIZE = 20
const LOAD_LIMIT = 500

type StatusFilter = "all" | "completed" | "pending" | "failed"

const STATUS_CONFIG: Record<
  PaymentTransaction["status"],
  { label: string; className: string }
> = {
  completed: { label: "Completed", className: "bg-green-100 text-green-700" },
  processing: { label: "Processing", className: "bg-blue-100 text-blue-700" },
  pending: { label: "Pending", className: "bg-yellow-100 text-yellow-700" },
  failed: { label: "Failed", className: "bg-red-100 text-red-700" },
  cancelled: { label: "Cancelled", className: "bg-gray-100 text-gray-500" },
  expired: { label: "Expired", className: "bg-gray-100 text-gray-500" },
  reversed: { label: "Reversed", className: "bg-orange-100 text-orange-700" },
}

const STATUS_FILTER_GROUPS: Record<StatusFilter, PaymentTransaction["status"][]> = {
  all: [],
  completed: ["completed"],
  pending: ["pending", "processing"],
  failed: ["failed", "cancelled", "expired", "reversed"],
}

function maskPhone(phone: string): string {
  if (!phone) return "—"
  const digits = phone.replace(/\D/g, "")
  if (digits.length <= 6) return phone
  return `${digits.slice(0, 4)}****${digits.slice(-3)}`
}

export function TransactionsCard() {
  const { company } = useAuth()
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [search, setSearch] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const fetchTransactions = useCallback(async () => {
    if (!company) return
    const supabase = createClient()
    const { data, error: fetchError } = await supabase
      .from("payment_transactions")
      .select("*")
      .eq("company_id", company.id)
      .order("created_at", { ascending: false })
      .limit(LOAD_LIMIT)

    if (fetchError) {
      setError("Failed to load transactions")
    } else {
      setTransactions((data as PaymentTransaction[]) ?? [])
      setError(null)
    }
    setLoading(false)
  }, [company])

  useEffect(() => {
    queueMicrotask(fetchTransactions)
  }, [fetchTransactions])

  const filtered = useMemo(() => {
    const statuses = STATUS_FILTER_GROUPS[statusFilter]
    const searchLower = search.trim().toLowerCase()
    const fromTime = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null
    const toTime = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null

    return transactions.filter((tx) => {
      if (statuses.length && !statuses.includes(tx.status)) return false

      const createdAt = new Date(tx.created_at).getTime()
      if (fromTime !== null && createdAt < fromTime) return false
      if (toTime !== null && createdAt > toTime) return false

      if (searchLower) {
        const haystack =
          `${tx.external_reference} ${tx.phone_number} ${tx.mpesa_receipt ?? ""} ${
            tx.checkout_request_id ?? ""
          }`.toLowerCase()
        if (!haystack.includes(searchLower)) return false
      }

      return true
    })
  }, [transactions, statusFilter, search, dateFrom, dateTo])

  const stats = useMemo(() => {
    const completed = filtered.filter((tx) => tx.status === "completed")
    return {
      total: filtered.length,
      completed: completed.length,
      pending: filtered.filter((tx) => tx.status === "pending" || tx.status === "processing")
        .length,
      failed: filtered.filter(
        (tx) =>
          tx.status === "failed" || tx.status === "cancelled" || tx.status === "expired"
      ).length,
      collected: completed.reduce((sum, tx) => sum + Number(tx.amount || 0), 0),
    }
  }, [filtered])

  const visible = filtered.slice(0, visibleCount)

  function resetFilters(next: Partial<Record<"status" | "search" | "from" | "to", string>>) {
    if ("status" in next) setStatusFilter(next.status as StatusFilter)
    if ("search" in next) setSearch(next.search ?? "")
    if ("from" in next) setDateFrom(next.from ?? "")
    if ("to" in next) setDateTo(next.to ?? "")
    setVisibleCount(PAGE_SIZE)
  }

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Activity className="h-5 w-5 text-orange-600" />
            Payment Transactions
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            STK Push usage and outcomes across your payment channels
            {transactions.length >= LOAD_LIMIT ? ` (latest ${LOAD_LIMIT})` : ""}.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={fetchTransactions} disabled={loading}>
          <ArrowDownToLine className={cn("h-4 w-4 mr-1.5", loading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Requests</p>
          <p className="text-xl font-bold mt-0.5">{stats.total}</p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Successful</p>
          <p className="text-xl font-bold mt-0.5 text-green-600">{stats.completed}</p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Pending</p>
          <p className="text-xl font-bold mt-0.5 text-yellow-600">{stats.pending}</p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Failed</p>
          <p className="text-xl font-bold mt-0.5 text-red-600">{stats.failed}</p>
        </div>
        <div className="rounded-lg border p-3 col-span-2 lg:col-span-1">
          <p className="text-xs text-muted-foreground">Collected</p>
          <p className="text-xl font-bold mt-0.5">{formatCurrency(stats.collected)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-[180px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search reference, phone, receipt..."
            className="pl-9"
            value={search}
            onChange={(e) => resetFilters({ search: e.target.value })}
          />
        </div>

        <Input
          type="date"
          className="w-auto"
          value={dateFrom}
          onChange={(e) => resetFilters({ from: e.target.value })}
          aria-label="From date"
        />
        <span className="text-xs text-muted-foreground">to</span>
        <Input
          type="date"
          className="w-auto"
          value={dateTo}
          onChange={(e) => resetFilters({ to: e.target.value })}
          aria-label="To date"
        />

        <div className="flex gap-1 ml-auto">
          {(Object.keys(STATUS_FILTER_GROUPS) as StatusFilter[]).map((key) => (
            <Button
              key={key}
              variant={statusFilter === key ? "secondary" : "ghost"}
              size="sm"
              className="capitalize h-8"
              onClick={() => resetFilters({ status: key })}
            >
              {key}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-muted-foreground">
          <CheckCircle2 className="h-10 w-10 mb-2 opacity-30" />
          <p className="text-sm font-medium">No transactions found</p>
          <p className="text-xs mt-1">
            {transactions.length === 0
              ? "M-Pesa payments will appear here once customers start paying"
              : "Adjust the filters above"}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="hidden md:grid grid-cols-12 gap-3 px-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">
            <span className="col-span-3">Date</span>
            <span className="col-span-3">Reference</span>
            <span className="col-span-2">Phone</span>
            <span className="col-span-2 text-right">Amount</span>
            <span className="col-span-2 text-right">Status</span>
          </div>

          {visible.map((tx) => {
            const statusConfig = STATUS_CONFIG[tx.status] || STATUS_CONFIG.cancelled
            return (
              <div
                key={tx.id}
                className="grid grid-cols-2 md:grid-cols-12 gap-x-3 gap-y-1 items-center rounded-lg border px-3 py-2.5 text-sm hover:bg-muted/40 transition-colors"
              >
                <span className="md:col-span-3 text-xs text-muted-foreground">
                  {new Date(tx.created_at).toLocaleString()}
                </span>
                <span className="md:col-span-3 font-mono text-xs truncate" title={tx.external_reference}>
                  {tx.external_reference}
                </span>
                <span className="md:col-span-2 font-mono text-xs text-muted-foreground">
                  {maskPhone(tx.phone_number)}
                </span>
                <span className="md:col-span-2 md:text-right font-medium">
                  {formatCurrency(Number(tx.amount))}
                </span>
                <span className="md:col-span-2 flex md:justify-end">
                  <Badge className={cn("text-[10px]", statusConfig.className)}>
                    {tx.status === "pending" || tx.status === "processing" ? (
                      <Clock className="h-2.5 w-2.5 mr-0.5" />
                    ) : tx.status === "completed" ? (
                      <CheckCircle2 className="h-2.5 w-2.5 mr-0.5" />
                    ) : (
                      <XCircle className="h-2.5 w-2.5 mr-0.5" />
                    )}
                    {statusConfig.label}
                  </Badge>
                </span>
              </div>
            )
          })}

          {filtered.length > visibleCount && (
            <Button
              variant="outline"
              size="sm"
              className="w-full mt-1"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              Show more ({filtered.length - visibleCount} remaining)
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
