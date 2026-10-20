"use client"

import { useState, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Receipt, Info } from "lucide-react"
import { formatCurrency } from "@/lib/utils"

interface FeeTier {
  description: string
  percentage: number | null
  fixed: number | null
}

interface FeesResponse {
  schedule: {
    source: "payhero" | "unavailable"
    tiers: FeeTier[]
    fetched_at: string | null
    message: string | null
  }
  confirmed: {
    available: boolean
    transaction_count: number
    fee_total: number | null
    currency: string
    sampled: number
    message: string | null
  }
}

export function FeeScheduleCard() {
  const [data, setData] = useState<FeesResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetch("/api/payments/payhero/fees")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setData(json)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Receipt className="h-5 w-5 text-blue-600" />
            STK Push Fees &amp; Usage
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Actual fees are only shown when PayHero reports them — estimates are never presented as
            confirmed charges.
          </p>
        </div>
        {data?.schedule.source === "payhero" && (
          <Badge className="bg-blue-100 text-blue-700">PayHero schedule</Badge>
        )}
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          <div
            className={
              data?.confirmed.available
                ? "rounded-lg border border-green-200 bg-green-50 p-4"
                : "rounded-lg border bg-muted/40 p-4"
            }
          >
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Confirmed provider fees
            </p>
            {data?.confirmed.available ? (
              <p className="text-lg font-semibold text-green-700 mt-1">
                {formatCurrency(Number(data.confirmed.fee_total || 0))}{" "}
                <span className="text-sm font-normal text-green-700/80">
                  {data.confirmed.currency} across {data.confirmed.transaction_count} transaction
                  {data.confirmed.transaction_count === 1 ? "" : "s"}
                </span>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground mt-1">
                {data?.confirmed.message ||
                  "No per-transaction fee data returned by PayHero for recent transactions."}
              </p>
            )}
            {data && data.confirmed.sampled > 0 && (
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Based on the {data.confirmed.sampled} most recent provider transactions.
              </p>
            )}
          </div>

          <div className="rounded-lg border p-4">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
              Published fee schedule
            </p>
            {data?.schedule.tiers.length ? (
              <div className="space-y-1.5">
                {data.schedule.tiers.map((tier, index) => (
                  <div
                    key={`${tier.description}-${index}`}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="truncate">{tier.description}</span>
                    <span className="font-mono text-xs shrink-0 text-muted-foreground">
                      {tier.percentage !== null ? `${tier.percentage}%` : ""}
                      {tier.percentage !== null && tier.fixed !== null ? " + " : ""}
                      {tier.fixed !== null ? formatCurrency(tier.fixed) : ""}
                    </span>
                  </div>
                ))}
                {data.schedule.fetched_at && (
                  <p className="text-[11px] text-muted-foreground pt-1">
                    Retrieved from PayHero {new Date(data.schedule.fetched_at).toLocaleString()} —
                    reference only; charges are confirmed per transaction above.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {data?.schedule.message ||
                    "Fee schedule unavailable. Check your PayHero dashboard for current rates."}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
