"use client"

import { useDemoStore } from "@/stores/demo-store"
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
  DialogFooter,
} from "@/components/ui/dialog"
import { cn, formatCurrency } from "@/lib/utils"
import { Search, Plus, Pencil } from "lucide-react"
import { useState } from "react"

export default function DemoProductsPage() {
  const products = useDemoStore((s) => s.products)
  const [search, setSearch] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)

  const filtered = products.filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="text-sm text-muted-foreground">{products.length} products</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4 mr-2" /> Add Product</Button>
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
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">SKU</th>
                  <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">Category</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Price</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Stock</th>
                  <th className="text-center text-xs font-medium text-muted-foreground px-4 py-3">Status</th>
                  <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((product) => (
                  <tr key={product.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 text-lg" style={{ backgroundColor: product.color + "20" }}>
                        {product.emoji}
                      </div>
                        <span className="text-sm font-medium">{product.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3"><span className="text-sm font-mono">{product.sku}</span></td>
                    <td className="px-4 py-3"><span className="text-sm">{product.category}</span></td>
                    <td className="px-4 py-3 text-right"><span className="text-sm font-medium">{formatCurrency(product.price)}</span></td>
                    <td className="px-4 py-3 text-right"><span className="text-sm">{product.stock}</span></td>
                    <td className="px-4 py-3 text-center">
                      <Badge className={cn("text-[10px] px-2 py-0",
                        product.status === "in_stock" ? "bg-green-100 text-green-700 border-green-200" :
                        product.status === "low_stock" ? "bg-yellow-100 text-yellow-700 border-yellow-200" :
                        "bg-red-100 text-red-700 border-red-200"
                      )}>
                        {product.status === "in_stock" ? "In Stock" : product.status === "low_stock" ? "Low Stock" : "Out of Stock"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8"><Pencil className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Product</DialogTitle>
            <DialogDescription>
              Fill in the details to add a new product.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="col-span-1 sm:col-span-2 space-y-1.5">
                <Label htmlFor="demo-name">Product Name *</Label>
                <Input id="demo-name" placeholder="e.g. Tusker Beer" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="demo-sku">SKU *</Label>
                <Input id="demo-sku" placeholder="e.g. TB-001" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="demo-barcode">Barcode</Label>
                <Input id="demo-barcode" placeholder="Optional" />
              </div>
              <div className="col-span-1 sm:col-span-2 space-y-1.5">
                <Label htmlFor="demo-desc">Description</Label>
                <Input id="demo-desc" placeholder="Optional description" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="demo-price">Selling Price (KES) *</Label>
                <Input id="demo-price" type="number" placeholder="250.00" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="demo-cost">Cost Price (KES) *</Label>
                <Input id="demo-cost" type="number" placeholder="180.00" />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setDialogOpen(false)}>
              Create Product
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
