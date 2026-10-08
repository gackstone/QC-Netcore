"use client"

import { useDemoStore } from "@/stores/demo-store"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { cn, formatCurrency } from "@/lib/utils"
import { Search, Package, AlertTriangle, TrendingDown } from "lucide-react"
import { useState } from "react"

export default function DemoInventoryPage() {
  const products = useDemoStore((s) => s.products)
  const [search, setSearch] = useState("")

  const totalProducts = products.length
  const lowStock = products.filter((p) => p.status === "low_stock").length
  const outOfStock = products.filter((p) => p.status === "out_of_stock").length
  const inventoryValue = products.reduce((s, p) => s + p.cost * p.stock, 0)

  const filtered = products.filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Inventory</h1>
        <p className="text-sm text-muted-foreground">Stock levels and inventory value</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Products</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{totalProducts}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Low Stock</CardTitle>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold text-yellow-600">{lowStock}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Out of Stock</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold text-red-600">{outOfStock}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Inventory Value</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(inventoryValue)}</div></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-muted/50">
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Product</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Stock</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Min Stock</th>
                  <th className="text-center text-xs font-medium text-muted-foreground px-4 py-3">Status</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 text-sm font-medium">{p.name}</td>
                    <td className="px-4 py-3 text-sm text-right">{p.stock}</td>
                    <td className="px-4 py-3 text-sm text-right text-muted-foreground">{p.minStock}</td>
                    <td className="px-4 py-3 text-center">
                      <Badge className={cn("text-[10px] px-2 py-0",
                        p.status === "in_stock" ? "bg-green-100 text-green-700 border-green-200" :
                        p.status === "low_stock" ? "bg-yellow-100 text-yellow-700 border-yellow-200" :
                        "bg-red-100 text-red-700 border-red-200"
                      )}>
                        {p.status === "in_stock" ? "In Stock" : p.status === "low_stock" ? "Low Stock" : "Out of Stock"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-right font-medium">{formatCurrency(p.cost * p.stock)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
