"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency } from "@/lib/utils"
import toast from "react-hot-toast"
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingCart,
  Package,
  AlertTriangle,
  CreditCard,
  BarChart3,
  Loader2,
  PackageCheck,
} from "lucide-react"
import { ProductsSoldTable } from "@/components/reports/products-sold-table"

interface SalesSummary {
  period: string
  total: number
  count: number
}

interface TopProduct {
  product_name: string
  total_quantity: number
  total_revenue: number
}

interface LowStockProduct {
  id: string
  name: string
  sku: string
  current_stock: number
  min_stock: number
}

interface ExpenseBreakdown {
  category: string
  total: number
}

interface OverviewStats {
  totalRevenue: number
  totalExpenses: number
  netProfit: number
  totalTransactions: number
}

const PERIOD_OPTIONS = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
] as const

export default function ReportsPage() {
  const { company, branch } = useAuth()
  const [activeTab, setActiveTab] = useState<"products_sold" | "overview">("products_sold")
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily")

  const [overview, setOverview] = useState<OverviewStats>({
    totalRevenue: 0,
    totalExpenses: 0,
    netProfit: 0,
    totalTransactions: 0,
  })
  const [salesSummary, setSalesSummary] = useState<SalesSummary[]>([])
  const [topProducts, setTopProducts] = useState<TopProduct[]>([])
  const [lowStockProducts, setLowStockProducts] = useState<LowStockProduct[]>([])
  const [expenseBreakdown, setExpenseBreakdown] = useState<ExpenseBreakdown[]>([])

  const fetchReports = useCallback(async () => {
    if (!company?.id || !branch?.id) return
    setLoading(true)

    try {
      const supabase = createClient()

      const [
        salesRes,
        expensesRes,
        topProductsRes,
        productsRes,
        expensesByCategoryRes,
      ] = await Promise.all([
        supabase
          .from("sales")
          .select("total_amount, status, created_at")
          .eq("company_id", company.id)
          .eq("branch_id", branch.id)
          .is("deleted_at", null),
        supabase
          .from("expenses")
          .select("amount, category, expense_date")
          .eq("company_id", company.id)
          .eq("branch_id", branch.id)
          .is("deleted_at", null),
        supabase
          .from("sale_items")
          .select("product_name, quantity, total, sales!inner(company_id, branch_id, status)")
          .eq("sales.company_id", company.id)
          .eq("sales.branch_id", branch.id)
          .eq("sales.status", "completed"),
        supabase
          .from("products")
          .select("*")
          .eq("company_id", company.id)
          .eq("is_active", true)
          .is("deleted_at", null),
        supabase
          .from("expenses")
          .select("category, amount")
          .eq("company_id", company.id)
          .eq("branch_id", branch.id)
          .is("deleted_at", null),
      ])

      const completedSales = (salesRes.data || []).filter(
        (s: Record<string, unknown>) => s.status === "completed"
      )
      const totalRevenue = completedSales.reduce(
        (sum: number, s: Record<string, unknown>) => sum + ((s.total_amount as number) || 0),
        0
      )
      const totalExpenses = (expensesRes.data || []).reduce(
        (sum: number, e: Record<string, unknown>) => sum + ((e.amount as number) || 0),
        0
      )
      const totalTransactions = completedSales.length

      setOverview({
        totalRevenue,
        totalExpenses,
        netProfit: totalRevenue - totalExpenses,
        totalTransactions,
      })

      const salesMap = new Map<string, SalesSummary>()
      for (const sale of completedSales) {
        const date = new Date(sale.created_at as string)
        let key: string

        if (period === "daily") {
          key = date.toLocaleDateString("en-KE", { month: "short", day: "numeric" })
        } else if (period === "weekly") {
          const weekStart = new Date(date)
          weekStart.setDate(date.getDate() - date.getDay())
          key = weekStart.toLocaleDateString("en-KE", { month: "short", day: "numeric" })
        } else {
          key = date.toLocaleDateString("en-KE", { month: "short", year: "numeric" })
        }

        const existing = salesMap.get(key) || { period: key, total: 0, count: 0 }
        existing.total += (sale.total_amount as number) || 0
        existing.count += 1
        salesMap.set(key, existing)
      }
      setSalesSummary(Array.from(salesMap.values()).slice(-12))

      const productMap = new Map<string, TopProduct>()
      for (const item of topProductsRes.data || []) {
        const row = item as Record<string, unknown>
        const saleData = row.sales as Record<string, unknown> | null
        if (!saleData || saleData.status !== "completed") continue
        const productName = row.product_name as string
        const quantity = row.quantity as number
        const total = row.total as number
        const existing = productMap.get(productName) || {
          product_name: productName,
          total_quantity: 0,
          total_revenue: 0,
        }
        existing.total_quantity += quantity
        existing.total_revenue += total
        productMap.set(productName, existing)
      }
      setTopProducts(
        Array.from(productMap.values())
          .sort((a, b) => b.total_revenue - a.total_revenue)
          .slice(0, 10)
      )

      const allProducts = (productsRes.data || []) as Array<Record<string, unknown>>

      const trackedProducts = allProducts.filter((p) => Boolean(p.track_stock))

      const lowStock: LowStockProduct[] = []

      for (const product of trackedProducts) {
        const productId = String(product.id)
        const minStock =
          Number(product.min_stock ?? product.min_stock_level ?? product.reorder_level) || 0

        const { data: stockData } = await supabase
          .from("stock_movements")
          .select("type, quantity")
          .eq("product_id", productId)
          .eq("company_id", company.id)
          .eq("branch_id", branch.id)

        let currentStock =
          !stockData || stockData.length === 0 ? Number(product.stock_quantity) || 0 : 0

        for (const movement of stockData || []) {
          const qty = Number(movement.quantity) || 0
          if (movement.type === "in" || movement.type === "purchase" || movement.type === "return") {
            currentStock += Math.abs(qty)
          } else if (
            movement.type === "out" ||
            movement.type === "sale" ||
            movement.type === "damage" ||
            movement.type === "transfer"
          ) {
            currentStock -= Math.abs(qty)
          } else if (movement.type === "adjustment") {
            currentStock += qty
          }
        }

        if (currentStock <= minStock) {
          lowStock.push({
            id: productId,
            name: String(product.name || ""),
            sku: String(product.sku || ""),
            current_stock: currentStock,
            min_stock: minStock,
          })
        }
      }

      setLowStockProducts(lowStock.sort((a, b) => a.current_stock - b.current_stock))

      const categoryMap = new Map<string, number>()
      for (const expense of expensesByCategoryRes.data || []) {
        const current = categoryMap.get(expense.category) || 0
        categoryMap.set(expense.category, current + expense.amount)
      }
      setExpenseBreakdown(
        Array.from(categoryMap.entries())
          .map(([category, total]) => ({ category, total }))
          .sort((a, b) => b.total - a.total)
      )
    } catch (error) {
      toast.error("Failed to load reports")
      console.error("[Reports] Failed to load reports:", error)
    } finally {
      setLoading(false)
    }
  }, [company, branch, period])

  useEffect(() => {
    fetchReports()
  }, [fetchReports])

  const maxSalesValue = Math.max(...salesSummary.map((s) => s.total), 1)
  const maxExpenseValue = Math.max(...expenseBreakdown.map((e) => e.total), 1)

  return (
    <div className="space-y-6">
      {/* Report Category Tabs */}
      <div className="flex items-center gap-2 border-b pb-3">
        <Button
          variant={activeTab === "products_sold" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("products_sold")}
          className="gap-2 text-xs font-semibold"
        >
          <PackageCheck className="h-4 w-4" />
          <span>Successful Products Sold</span>
        </Button>
        <Button
          variant={activeTab === "overview" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("overview")}
          className="gap-2 text-xs font-semibold"
        >
          <BarChart3 className="h-4 w-4" />
          <span>Overview & Analytics</span>
        </Button>
      </div>

      {activeTab === "products_sold" ? (
        <ProductsSoldTable />
      ) : loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Total Revenue</p>
                  <p className="text-2xl font-bold">{formatCurrency(overview.totalRevenue)}</p>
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
                  <p className="text-xs font-medium text-muted-foreground">Total Expenses</p>
                  <p className="text-2xl font-bold">{formatCurrency(overview.totalExpenses)}</p>
                </div>
                <div className="rounded-lg bg-red-500/10 p-2">
                  <TrendingDown className="h-5 w-5 text-red-500" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Net Profit</p>
                  <p
                    className="text-2xl font-bold"
                    style={{ color: overview.netProfit >= 0 ? undefined : "hsl(var(--destructive))" }}
                  >
                    {formatCurrency(overview.netProfit)}
                  </p>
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
                  <p className="text-2xl font-bold">{overview.totalTransactions.toLocaleString()}</p>
                </div>
                <div className="rounded-lg bg-blue-500/10 p-2">
                  <ShoppingCart className="h-5 w-5 text-blue-500" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">Sales Summary</CardTitle>
                <Select value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
                  <SelectTrigger className="h-8 w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PERIOD_OPTIONS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {salesSummary.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <BarChart3 className="mb-2 h-8 w-8 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No sales data available</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {salesSummary.map((item) => (
                    <div key={item.period} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{item.period}</span>
                        <span className="text-muted-foreground">
                          {formatCurrency(item.total)} ({item.count} sales)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{
                            width: `${Math.max((item.total / maxSalesValue) * 100, 2)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Expense Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              {expenseBreakdown.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <CreditCard className="mb-2 h-8 w-8 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No expense data available</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {expenseBreakdown.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{item.category}</span>
                        <span className="text-muted-foreground">{formatCurrency(item.total)}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-orange-400 transition-all duration-500"
                          style={{
                            width: `${Math.max((item.total / maxExpenseValue) * 100, 2)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Top Selling Products</CardTitle>
            </CardHeader>
            <CardContent>
              {topProducts.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <Package className="mb-2 h-8 w-8 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No product data available</p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50 text-left text-xs font-medium uppercase text-muted-foreground">
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Product</th>
                        <th className="px-3 py-2 text-right">Qty Sold</th>
                        <th className="px-3 py-2 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {topProducts.map((product, index) => (
                        <tr key={product.product_name}>
                          <td className="px-3 py-2 text-muted-foreground">{index + 1}</td>
                          <td className="px-3 py-2 font-medium">{product.product_name}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {product.total_quantity.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-right font-medium">
                            {formatCurrency(product.total_revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">Low Stock Report</CardTitle>
                {lowStockProducts.length > 0 && (
                  <Badge className="bg-orange-100 text-orange-800 border border-orange-200 text-xs">
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    {lowStockProducts.length} items
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {lowStockProducts.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <Package className="mb-2 h-8 w-8 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">All products are well stocked</p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50 text-left text-xs font-medium uppercase text-muted-foreground">
                        <th className="px-3 py-2">Product</th>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2 text-right">Current</th>
                        <th className="px-3 py-2 text-right">Min</th>
                        <th className="px-3 py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {lowStockProducts.map((product) => (
                        <tr key={product.id}>
                          <td className="px-3 py-2 font-medium">{product.name}</td>
                          <td className="px-3 py-2 text-muted-foreground">{product.sku}</td>
                          <td className="px-3 py-2 text-right">{product.current_stock}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {product.min_stock}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {product.current_stock <= 0 ? (
                              <Badge
                                className="bg-red-100 text-red-800 border border-red-200 text-xs"
                              >
                                Out of Stock
                              </Badge>
                            ) : (
                              <Badge
                                className="bg-orange-100 text-orange-800 border border-orange-200 text-xs"
                              >
                                Low
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Revenue vs Expenses</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end gap-8 py-8">
              <div className="flex-1 space-y-2 text-center">
                <p className="text-sm font-medium text-muted-foreground">Revenue</p>
                <div className="relative mx-auto w-full max-w-[200px]">
                  <div
                    className="mx-auto w-24 rounded-t-lg bg-green-500 transition-all duration-700"
                    style={{
                      height: `${Math.max(
                        (overview.totalRevenue / Math.max(overview.totalRevenue, overview.totalExpenses, 1)) * 200,
                        8
                      )}px`,
                    }}
                  />
                </div>
                <p className="text-sm font-semibold">{formatCurrency(overview.totalRevenue)}</p>
              </div>
              <div className="flex-1 space-y-2 text-center">
                <p className="text-sm font-medium text-muted-foreground">Expenses</p>
                <div className="relative mx-auto w-full max-w-[200px]">
                  <div
                    className="mx-auto w-24 rounded-t-lg bg-red-400 transition-all duration-700"
                    style={{
                      height: `${Math.max(
                        (overview.totalExpenses / Math.max(overview.totalRevenue, overview.totalExpenses, 1)) * 200,
                        8
                      )}px`,
                    }}
                  />
                </div>
                <p className="text-sm font-semibold">{formatCurrency(overview.totalExpenses)}</p>
              </div>
              <div className="flex-1 space-y-2 text-center">
                <p className="text-sm font-medium text-muted-foreground">Net Profit</p>
                <div className="relative mx-auto w-full max-w-[200px]">
                  <div
                    className="mx-auto w-24 rounded-t-lg bg-primary transition-all duration-700"
                    style={{
                      height: `${Math.max(
                        (Math.abs(overview.netProfit) / Math.max(overview.totalRevenue, overview.totalExpenses, 1)) * 200,
                        8
                      )}px`,
                    }}
                  />
                </div>
                <p className="text-sm font-semibold">{formatCurrency(overview.netProfit)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      )}
    </div>
  )
}
