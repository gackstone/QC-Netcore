"use client"

import { useDemoStore } from "@/stores/demo-store"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatCurrency } from "@/lib/utils"
import { Search, Plus, Users, Phone, Mail } from "lucide-react"
import { useState } from "react"

export default function DemoCustomersPage() {
  const customers = useDemoStore((s) => s.customers)
  const [search, setSearch] = useState("")

  const filtered = customers.filter((c) => c.id !== "c1" && (!search || c.name.toLowerCase().includes(search.toLowerCase())))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} customers</p>
        </div>
        <Button><Plus className="h-4 w-4 mr-2" /> Add Customer</Button>
      </div>

      <Card>
        <CardHeader>
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search customers..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-muted/50">
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Customer</th>
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Phone</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Orders</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Total Spent</th>
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Last Purchase</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-xs font-medium">
                          {c.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-sm font-medium">{c.name}</p>
                          {c.email && <p className="text-xs text-muted-foreground">{c.email}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">{c.phone}</td>
                    <td className="px-4 py-3 text-sm text-right">{c.orders}</td>
                    <td className="px-4 py-3 text-sm text-right font-medium">{formatCurrency(c.totalSpent)}</td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{c.lastPurchase}</td>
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
