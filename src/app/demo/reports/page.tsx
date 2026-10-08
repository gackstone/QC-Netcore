"use client"

import { useDemoStore } from "@/stores/demo-store"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/utils"
import { DollarSign, ShoppingCart, TrendingUp, BarChart3 } from "lucide-react"

export default function DemoReportsPage() {
  const sales = useDemoStore((s) => s.sales)
  const expenses = useDemoStore((s) => s.expenses)

  const revenue = sales.reduce((s, sale) => s + sale.total, 0)
  const orders = sales.length
  const avgOrder = Math.round(revenue / orders)
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0)
  const profit = revenue - totalExpenses

  const paymentBreakdown = [
    { method: "M-Pesa", pct: 55 },
    { method: "Cash", pct: 30 },
    { method: "Card", pct: 15 },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        <p className="text-sm text-muted-foreground">Sales and financial overview</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(revenue)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Orders</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{orders}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Order</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(avgOrder)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(profit)}</div></CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">Payment Methods</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-4">
              {paymentBreakdown.map((p) => (
                <div key={p.method} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>{p.method}</span>
                    <span className="font-medium">{p.pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${p.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">Recent Sales</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {sales.slice(0, 5).map((sale) => (
                <div key={sale.id} className="flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium">{sale.customer}</p>
                    <p className="text-xs text-muted-foreground">{sale.invoice}</p>
                  </div>
                  <span className="font-medium">{formatCurrency(sale.total)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
