"use client"

import { useEffect, useState, useCallback } from "react"
import { useAuth } from "@/hooks/use-auth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatCurrency } from "@/lib/utils"
import {
  DollarSign,
  ShoppingCart,
  Users,
  TrendingUp,
  Package,
  AlertCircle,
  RotateCw,
} from "lucide-react"

interface DashboardStats {
  todaySales: number
  todaySalesChange: number
  todayOrders: number
  ordersChange: number
  customersCount: number
  customersChange: number
  profit: number
  profitMargin: number
  recentTransactions: {
    id: string
    invoice: string
    customer: string
    total: number
    payment: string
    status: string
    created_at: string
  }[]
  topProducts: {
    name: string
    amount: number
    quantity?: number
  }[]
}

export default function DashboardPage() {
  const { user, branch, isLoading: authLoading } = useAuth()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchStats = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const branchQuery = branch?.id ? `?branch_id=${encodeURIComponent(branch.id)}` : ""
      const res = await fetch(`/api/dashboard/stats${branchQuery}`, {
        credentials: "same-origin",
        cache: "no-store",
      })

      if (!res.ok) {
        throw new Error(`Failed to load statistics (${res.status})`)
      }

      const data = await res.json()
      if (data?.stats) {
        setStats(data.stats)
      } else {
        throw new Error(data?.error || "Invalid response shape")
      }
    } catch (err: any) {
      console.error("Dashboard data fetch error:", err)
      setError(err?.message || "Failed to load dashboard")
    } finally {
      setLoading(false)
    }
  }, [branch?.id])

  useEffect(() => {
    // If authentication is still initializing, remain in loading skeleton
    if (authLoading) return

    // If auth resolved and no user is signed in, stop loading (middleware handles redirect)
    if (!user) {
      setLoading(false)
      return
    }

    fetchStats()
  }, [authLoading, user, fetchStats])

  if (loading || authLoading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-36 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-4 rounded" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-36" />
              </CardHeader>
              <CardContent className="space-y-3">
                {Array.from({ length: 4 }).map((_, j) => (
                  <Skeleton key={j} className="h-10 w-full" />
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Overview of your business performance</p>
        </div>

        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <AlertCircle className="h-10 w-10 text-destructive mb-3" />
            <p className="text-sm font-medium mb-1">Unable to load dashboard data</p>
            <p className="text-xs text-muted-foreground max-w-sm mb-4">{error}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchStats()}
              className="gap-2"
            >
              <RotateCw className="h-4 w-4" />
              Try Again
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const todaySales = stats?.todaySales ?? 0
  const todaySalesChange = stats?.todaySalesChange ?? 0
  const todayOrders = stats?.todayOrders ?? 0
  const ordersChange = stats?.ordersChange ?? 0
  const customersCount = stats?.customersCount ?? 0
  const customersChange = stats?.customersChange ?? 0
  const profit = stats?.profit ?? 0
  const profitMargin = stats?.profitMargin ?? 0
  const recentTransactions = stats?.recentTransactions ?? []
  const topProducts = stats?.topProducts ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Overview of your business performance</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium">Today&apos;s Sales</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground shrink-0" />
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold truncate">{formatCurrency(todaySales)}</div>
            <p
              className={`text-[10px] sm:text-xs truncate ${
                todaySalesChange > 0
                  ? "text-green-600"
                  : todaySalesChange < 0
                  ? "text-red-600"
                  : "text-muted-foreground"
              }`}
            >
              {todaySalesChange > 0 ? `+${todaySalesChange}%` : `${todaySalesChange}%`} from yesterday
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium">Orders</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground shrink-0" />
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold truncate">{todayOrders}</div>
            <p
              className={`text-[10px] sm:text-xs truncate ${
                ordersChange > 0
                  ? "text-green-600"
                  : ordersChange < 0
                  ? "text-red-600"
                  : "text-muted-foreground"
              }`}
            >
              {ordersChange > 0 ? `+${ordersChange}%` : `${ordersChange}%`} from yesterday
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium">Customers</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground shrink-0" />
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold truncate">{customersCount}</div>
            <p
              className={`text-[10px] sm:text-xs truncate ${
                customersChange > 0 ? "text-green-600" : "text-muted-foreground"
              }`}
            >
              {customersChange > 0 ? `+${customersChange}% this week` : "registered customers"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 sm:p-6 pb-1 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium">Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground shrink-0" />
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0 sm:pt-0">
            <div className="text-lg sm:text-2xl font-bold truncate">{formatCurrency(profit)}</div>
            <p className="text-[10px] sm:text-xs text-green-600 truncate">
              +{profitMargin}% margin
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Recent Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            {recentTransactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <ShoppingCart className="h-8 w-8 mb-2 opacity-40" />
                <p className="text-sm">No transactions yet today</p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentTransactions.map((sale) => (
                  <div key={sale.id} className="flex items-center justify-between text-sm gap-2">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                      <span className="font-mono text-[11px] sm:text-xs text-muted-foreground shrink-0">
                        {sale.invoice}
                      </span>
                      <span className="font-medium truncate text-xs sm:text-sm">{sale.customer}</span>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      <span className="font-medium text-xs sm:text-sm">{formatCurrency(sale.total)}</span>
                      <Badge className="text-[10px] shrink-0 bg-green-50 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800">
                        {sale.payment}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Top Products</CardTitle>
          </CardHeader>
          <CardContent>
            {topProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <Package className="h-8 w-8 mb-2 opacity-40" />
                <p className="text-sm">No products sold yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {topProducts.map((p, i) => (
                  <div key={i} className="flex items-center justify-between text-sm gap-2">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted shrink-0">
                        <Package className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <span className="font-medium truncate text-xs sm:text-sm">{p.name}</span>
                    </div>
                    <span className="font-medium shrink-0 text-xs sm:text-sm">{formatCurrency(p.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
