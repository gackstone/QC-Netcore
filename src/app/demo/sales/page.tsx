"use client"

import { useDemoStore } from "@/stores/demo-store"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/utils"
import { Receipt } from "lucide-react"

export default function DemoSalesPage() {
  const sales = useDemoStore((s) => s.sales)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Sales</h1>
        <p className="text-sm text-muted-foreground">{sales.length} transactions</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-muted/50">
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Invoice</th>
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Customer</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Amount</th>
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Payment</th>
                  <th className="text-center text-xs font-medium text-muted-foreground px-4 py-3">Status</th>
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-mono">{sale.invoice}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm">{sale.customer}</td>
                    <td className="px-4 py-3 text-sm text-right font-medium">{formatCurrency(sale.total)}</td>
                    <td className="px-4 py-3">
                      <Badge className="text-[10px] border">{sale.payment}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge className="text-[10px] px-2 py-0 bg-green-100 text-green-700 border-green-200">{sale.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">{sale.date}</td>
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
