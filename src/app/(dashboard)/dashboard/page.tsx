"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { formatCurrency, formatDateTime } from "@/lib/utils"
import {
  TrendingUp,
  Package,
  AlertTriangle,
  Receipt,
  ShoppingCart,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react"

interface DashboardStats {
  todaySales: number
  todaySalesChange: number
  totalProducts: number
  lowStockCount: number
  recentTransactions: {
    id: string
    invoice_number: string
    total_amount: number
    payment_method: string
    status: string
    created_at: string
  }[]
  lowStockProducts: {
    id: string
    name: string
    sku: string
    min_stock: number
  }[]
}

export default function DashboardPage() {
  const { user, branch } = useAuth()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return

    async function fetchStats() {
      const supabase = createClient()
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todayIso = today.toISOString()

      const [
        todaySalesResult,
        totalProductsResult,
        lowStockResult,
        recentSalesResult,
      ] = await Promise.all([
        supabase
          .from("sales")
          .select("total_amount")
          .eq("company_id", user!.company_id)
          .eq("branch_id", branch?.id ?? "")
          .eq("status", "completed")
          .gte("created_at", todayIso),
        supabase
          .from("products")
          .select("id", { count: "exact", head: true })
          .eq("company_id", user!.company_id)
          .is("deleted_at", null),
        supabase
          .from("products")
          .select("id, name, sku, min_stock")
          .eq("company_id", user!.company_id)
          .is("deleted_at", null)
          .eq("track_stock", true),
        supabase
          .from("sales")
          .select("id, invoice_number, total_amount, payment_method, status, created_at")
          .eq("company_id", user!.company_id)
          .eq("branch_id", branch?.id ?? "")
          .order("created_at", { ascending: false })
          .limit(10),
      ])

      const todaySalesTotal =
        todaySalesResult.data?.reduce((sum, s) => sum + (s.total_amount ?? 0), 0) ?? 0

      const lowStockProducts =
        lowStockResult.data?.filter((p) => {
          const qty = (p as Record<string, unknown>).current_stock as number | undefined
          return qty !== undefined && qty <= (p.min_stock ?? 0)
        }) ?? []

      setStats({
        todaySales: todaySalesTotal,
        todaySalesChange: 0,
        totalProducts: totalProductsResult.count ?? 0,
        lowStockCount: lowStockProducts.length,
        recentTransactions: (recentSalesResult.data as DashboardStats["recentTransactions"]) ?? [],
        lowStockProducts,
      })
      setLoading(false)
    }

    fetchStats()
  }, [user, branch])

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  const statCards = [
    {
      title: "Today's Sales",
      value: formatCurrency(stats?.todaySales ?? 0),
      icon: TrendingUp,
      change: stats?.todaySalesChange ?? 0,
      changeLabel: "vs yesterday",
    },
    {
      title: "Total Products",
      value: (stats?.totalProducts ?? 0).toString(),
      icon: Package,
      change: null,
      changeLabel: "active products",
    },
    {
      title: "Low Stock Alerts",
      value: (stats?.lowStockCount ?? 0).toString(),
      icon: AlertTriangle,
      change: null,
      changeLabel: "need restocking",
      alert: (stats?.lowStockCount ?? 0) > 0,
    },
    {
      title: "Recent Transactions",
      value: (stats?.recentTransactions.length ?? 0).toString(),
      icon: Receipt,
      change: null,
      changeLabel: "today",
    },
  ]

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {stat.title}
              </CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                {stat.change !== null && stat.change !== 0 && (
                  <>
                    {stat.change > 0 ? (
                      <ArrowUpRight className="h-3 w-3 text-green-600" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3 text-red-600" />
                    )}
                    <span
                      className={
                        stat.change > 0 ? "text-green-600" : "text-red-600"
                      }
                    >
                      {Math.abs(stat.change)}%
                    </span>
                  </>
                )}
                <span>{stat.changeLabel}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              Recent Transactions
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats?.recentTransactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <ShoppingCart className="h-8 w-8 mb-2 opacity-50" />
                <p className="text-sm">No transactions today</p>
              </div>
            ) : (
              <div className="space-y-3">
                {stats?.recentTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">{tx.invoice_number}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(tx.created_at)}
                      </p>
                    </div>
                    <div className="text-right space-y-0.5">
                      <p className="text-sm font-semibold">
                        {formatCurrency(tx.total_amount)}
                      </p>
                      <Badge
                        className="text-[10px] px-1.5 py-0 bg-green-100 text-green-700 border-green-200"
                      >
                        {tx.payment_method}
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
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Low Stock Products
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats?.lowStockProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <Package className="h-8 w-8 mb-2 opacity-50" />
                <p className="text-sm">All products are well stocked</p>
              </div>
            ) : (
              <div className="space-y-3">
                {stats?.lowStockProducts.map((product) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">{product.name}</p>
                      <p className="text-xs text-muted-foreground">
                        SKU: {product.sku}
                      </p>
                    </div>
                    <Badge
                      className="text-[10px] px-1.5 py-0 bg-red-100 text-red-700 border-red-200"
                    >
                      Min: {product.min_stock}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
