"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { useDebounce } from "@/hooks/use-debounce"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils"
import { ITEMS_PER_PAGE, STOCK_MOVEMENT_TYPES } from "@/lib/constants"
import type { Product, StockMovement } from "@/types"
import {
  Search,
  Package,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowRightLeft,
  History,
  ChevronLeft,
  ChevronRight,
  Warehouse,
} from "lucide-react"
import toast from "react-hot-toast"

interface ProductWithStock extends Product {
  current_stock: number
}

interface MovementWithProduct extends StockMovement {
  product_name: string
  product_sku: string
}

function computeStockFromMovements(
  movements: Array<{ quantity: number; type: string }> | undefined,
  fallbackStockQuantity?: number
): number {
  if (!movements || movements.length === 0) {
    return Number(fallbackStockQuantity) || 0
  }
  return movements.reduce((sum, m) => {
    const qty = Number(m.quantity) || 0
    if (m.type === "in" || m.type === "purchase" || m.type === "return") {
      return sum + Math.abs(qty)
    }
    if (m.type === "out" || m.type === "sale" || m.type === "damage" || m.type === "transfer") {
      return sum - Math.abs(qty)
    }
    if (m.type === "adjustment") {
      return sum + qty
    }
    return sum
  }, 0)
}

export default function InventoryPage() {
  const { user, company, branch } = useAuth()
  const [products, setProducts] = useState<ProductWithStock[]>([])
  const [movements, setMovements] = useState<MovementWithProduct[]>([])
  const [total, setTotal] = useState(0)
  const [movementTotal, setMovementTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebounce(search, 300)
  const [stockFilter, setStockFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [movementPage, setMovementPage] = useState(1)
  const [adjustDialogOpen, setAdjustDialogOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<ProductWithStock | null>(null)
  const [saving, setSaving] = useState(false)

  const [adjustForm, setAdjustForm] = useState({
    type: "adjustment" as "purchase" | "sale" | "adjustment" | "return" | "transfer" | "damage",
    quantity: 1,
    notes: "",
  })

  const supabase = createClient()

  const fetchInventory = useCallback(async () => {
    if (!company) return
    setLoading(true)

    let query = supabase
      .from("products")
      .select("*, stock_movements(quantity, type)", { count: "exact" })
      .eq("company_id", company.id)
      .is("deleted_at", null)
      .eq("track_stock", true)

    if (debouncedSearch) {
      query = query.or(`name.ilike.%${debouncedSearch}%,sku.ilike.%${debouncedSearch}%`)
    }

    const from = (page - 1) * ITEMS_PER_PAGE
    const { data, count, error } = await query
      .order("name")
      .range(from, from + ITEMS_PER_PAGE - 1)

    if (error) {
      console.error("[Inventory] Failed to load inventory:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to load inventory")
      setLoading(false)
      return
    }

    const productsWithStock: ProductWithStock[] = (data || []).map((p: any) => {
      const current_stock = computeStockFromMovements(
        p.stock_movements,
        p.stock_quantity
      )
      const min_stock = Number(p.min_stock ?? p.min_stock_level ?? p.reorder_level) || 0
      const { stock_movements, ...product } = p
      void stock_movements
      return { ...product, min_stock, current_stock }
    })

    let filtered = productsWithStock
    if (stockFilter === "low") {
      filtered = productsWithStock.filter((p) => p.current_stock <= p.min_stock && p.current_stock > 0)
    } else if (stockFilter === "out") {
      filtered = productsWithStock.filter((p) => p.current_stock <= 0)
    } else if (stockFilter === "ok") {
      filtered = productsWithStock.filter((p) => p.current_stock > p.min_stock)
    }

    setProducts(filtered)
    setTotal(count || 0)
    setLoading(false)
  }, [company, debouncedSearch, page, stockFilter])

  const fetchMovements = useCallback(async () => {
    if (!company) return

    const query = supabase
      .from("stock_movements")
      .select("*, products!inner(name, sku)", { count: "exact" })
      .eq("company_id", company.id)

    const from = (movementPage - 1) * ITEMS_PER_PAGE
    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(from, from + ITEMS_PER_PAGE - 1)

    if (!error) {
      const enriched: MovementWithProduct[] = (data || []).map((m: any) => ({
        ...m,
        product_name: m.products?.name || "Unknown",
        product_sku: m.products?.sku || "",
      }))
      setMovements(enriched)
      setMovementTotal(count || 0)
    }
  }, [company, movementPage])

  useEffect(() => {
    fetchInventory()
  }, [fetchInventory])

  useEffect(() => {
    fetchMovements()
  }, [fetchMovements])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, stockFilter])

  const totalPages = Math.ceil(total / ITEMS_PER_PAGE)
  const movementTotalPages = Math.ceil(movementTotal / ITEMS_PER_PAGE)

  const stats = {
    totalProducts: products.length,
    lowStock: products.filter((p) => p.current_stock <= p.min_stock && p.current_stock > 0).length,
    outOfStock: products.filter((p) => p.current_stock <= 0).length,
    totalValue: products.reduce((sum, p) => sum + Math.max(0, p.current_stock) * p.cost_price, 0),
  }

  function openAdjustDialog(product: ProductWithStock) {
    setSelectedProduct(product)
    setAdjustForm({ type: "adjustment", quantity: 1, notes: "" })
    setAdjustDialogOpen(true)
  }

  async function handleAdjustStock() {
    if (!company || !branch || !selectedProduct) return
    if (adjustForm.quantity <= 0) {
      toast.error("Quantity must be greater than 0")
      return
    }

    if (
      adjustForm.quantity > selectedProduct.current_stock &&
      adjustForm.type === "adjustment"
    ) {
      toast.error("Cannot adjust more than current stock")
      return
    }

    setSaving(true)

    const quantity = adjustForm.type === "adjustment" ? -adjustForm.quantity : adjustForm.quantity

    const { error } = await supabase.from("stock_movements").insert({
      company_id: company.id,
      branch_id: branch.id,
      product_id: selectedProduct.id,
      type: adjustForm.type,
      quantity,
      notes: adjustForm.notes.trim() || null,
      performed_by: user?.id,
    })

    if (error) {
      console.error("[Inventory] Failed to record stock movement:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to record stock movement")
    } else {
      toast.success("Stock updated successfully")
      setAdjustDialogOpen(false)
      fetchInventory()
      fetchMovements()
    }
    setSaving(false)
  }

  function getStockStatus(p: ProductWithStock) {
    if (p.current_stock <= 0) return "Out of Stock"
    if (p.current_stock <= p.min_stock) return "Low Stock"
    return "In Stock"
  }

  return (
    <>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory</h1>
          <p className="text-sm text-muted-foreground">
            Monitor stock levels and manage stock movements
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-primary/10 p-2">
                  <Package className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Products Tracked</p>
                  <p className="text-xl font-semibold">{stats.totalProducts}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-orange-500/10 p-2">
                  <AlertTriangle className="h-5 w-5 text-orange-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Low Stock</p>
                  <p className="text-xl font-semibold">{stats.lowStock}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-red-500/10 p-2">
                  <Warehouse className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Out of Stock</p>
                  <p className="text-xl font-semibold">{stats.outOfStock}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-500/10 p-2">
                  <Package className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Stock Value</p>
                  <p className="text-xl font-semibold">{formatCurrency(stats.totalValue)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="stock">
          <TabsList>
            <TabsTrigger value="stock" className="gap-2">
              <Package className="h-4 w-4" />
              Stock Levels
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-2">
              <History className="h-4 w-4" />
              Movement History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="stock" className="space-y-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search by product name or SKU..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  <Select value={stockFilter} onValueChange={setStockFilter}>
                    <SelectTrigger className="w-full sm:w-[160px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Stock</SelectItem>
                      <SelectItem value="ok">In Stock</SelectItem>
                      <SelectItem value="low">Low Stock</SelectItem>
                      <SelectItem value="out">Out of Stock</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                        Product
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                        SKU
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                        Current Stock
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                        Min Stock
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-medium text-muted-foreground">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                        Unit Cost
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <tr key={i} className="border-b">
                          <td colSpan={7} className="px-4 py-3">
                            <div className="h-5 animate-pulse rounded bg-muted" />
                          </td>
                        </tr>
                      ))
                    ) : products.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-12 text-center text-muted-foreground"
                        >
                          No products found
                        </td>
                      </tr>
                    ) : (
                      products.map((product) => {
                        const isLow =
                          product.current_stock <= product.min_stock &&
                          product.current_stock > 0
                        const isOut = product.current_stock <= 0

                        return (
                          <tr
                            key={product.id}
                            className={cn(
                              "border-b transition-colors hover:bg-muted/30",
                              (isLow || isOut) && "bg-orange-50/50"
                            )}
                          >
                            <td className="px-4 py-3">
                              <p className="font-medium">{product.name}</p>
                            </td>
                            <td className="px-4 py-3 text-sm font-mono text-muted-foreground">
                              {product.sku}
                            </td>
                            <td
                              className={cn(
                                "px-4 py-3 text-right text-sm font-semibold",
                                isOut && "text-red-600",
                                isLow && "text-orange-600"
                              )}
                            >
                              {formatNumber(product.current_stock)} {product.unit}
                            </td>
                            <td className="px-4 py-3 text-right text-sm text-muted-foreground">
                              {formatNumber(product.min_stock)} {product.unit}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Badge
                                className={cn(
                                  "border-transparent",
                                  isOut && "bg-red-500/10 text-red-700",
                                  isLow && "bg-orange-500/10 text-orange-700",
                                  !isOut && !isLow && "bg-green-500/10 text-green-700"
                                )}
                              >
                                {(isLow || isOut) && (
                                  <AlertTriangle className="mr-1 h-3 w-3" />
                                )}
                                {getStockStatus(product)}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-right text-sm">
                              {formatCurrency(product.cost_price)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1.5"
                                onClick={() => openAdjustDialog(product)}
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" />
                                Adjust
                              </Button>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t px-4 py-3">
                  <p className="text-sm text-muted-foreground">
                    Showing {(page - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(page * ITEMS_PER_PAGE, total)} of {total}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="history" className="space-y-4">
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                        Product
                      </th>
                      <th className="px-4 py-3 text-center text-sm font-medium text-muted-foreground">
                        Type
                      </th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                        Quantity
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                        Notes
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-12 text-center text-muted-foreground"
                        >
                          No stock movements recorded
                        </td>
                      </tr>
                    ) : (
                      movements.map((movement) => (
                        <tr
                          key={movement.id}
                          className="border-b transition-colors hover:bg-muted/30"
                        >
                          <td className="px-4 py-3 text-sm">
                            {formatDate(movement.created_at)}
                          </td>
                          <td className="px-4 py-3">
                            <div>
                              <p className="text-sm font-medium">
                                {movement.product_name}
                              </p>
                              <p className="text-xs font-mono text-muted-foreground">
                                {movement.product_sku}
                              </p>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Badge
                              className={cn(
                                "border-transparent gap-1",
                                movement.type === "purchase" &&
                                  "bg-green-500/10 text-green-700",
                                movement.type === "sale" &&
                                  "bg-red-500/10 text-red-700",
                                movement.type === "transfer" &&
                                  "bg-blue-500/10 text-blue-700",
                                movement.type === "adjustment" &&
                                  "bg-yellow-500/10 text-yellow-700",
                                movement.type === "return" &&
                                  "bg-purple-500/10 text-purple-700",
                                movement.type === "damage" &&
                                  "bg-orange-500/10 text-orange-700"
                              )}
                            >
                              {movement.type === "purchase" && (
                                <ArrowDown className="h-3 w-3" />
                              )}
                              {movement.type === "sale" && (
                                <ArrowUp className="h-3 w-3" />
                              )}
                              {movement.type === "transfer" && (
                                <ArrowRightLeft className="h-3 w-3" />
                              )}
                              {STOCK_MOVEMENT_TYPES.find(
                                (t) => t.value === movement.type
                              )?.label || movement.type}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right text-sm font-medium">
                            {["sale", "damage"].includes(movement.type) ? "-" : "+"}
                            {formatNumber(movement.quantity)}
                          </td>
                          <td className="px-4 py-3 text-sm text-muted-foreground">
                            {movement.notes || "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {movementTotalPages > 1 && (
                <div className="flex items-center justify-between border-t px-4 py-3">
                  <p className="text-sm text-muted-foreground">
                    Showing {(movementPage - 1) * ITEMS_PER_PAGE + 1}–
                    {Math.min(movementPage * ITEMS_PER_PAGE, movementTotal)} of{" "}
                    {movementTotal}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setMovementPage((p) => Math.max(1, p - 1))}
                      disabled={movementPage === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      {movementPage} / {movementTotalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setMovementPage((p) => Math.min(movementTotalPages, p + 1))
                      }
                      disabled={movementPage === movementTotalPages}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={adjustDialogOpen} onOpenChange={setAdjustDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adjust Stock</DialogTitle>
            <DialogDescription>
              {selectedProduct && (
                <>
                  Update stock for <strong>{selectedProduct.name}</strong> — current
                  stock: {formatNumber(selectedProduct.current_stock)}{" "}
                  {selectedProduct.unit}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label>Movement Type</Label>
              <Select
                value={adjustForm.type}
                onValueChange={(v) =>
                  setAdjustForm({
                    ...adjustForm,
                    type: v as "purchase" | "sale" | "adjustment" | "return" | "transfer" | "damage",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STOCK_MOVEMENT_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quantity">Quantity</Label>
              <Input
                id="quantity"
                type="number"
                min={1}
                value={adjustForm.quantity}
                onChange={(e) =>
                  setAdjustForm({
                    ...adjustForm,
                    quantity: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                rows={2}
                placeholder="Optional reason for adjustment..."
                value={adjustForm.notes}
                onChange={(e) =>
                  setAdjustForm({ ...adjustForm, notes: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleAdjustStock} disabled={saving}>
              {saving ? "Saving..." : "Confirm Adjustment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
