"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn, formatCurrency, formatDateTime, generateInvoiceNumber } from "@/lib/utils"
import { PAYMENT_METHODS, PURCHASE_STATUSES, ITEMS_PER_PAGE } from "@/lib/constants"
import type { Purchase, PurchaseItem, Supplier, Product } from "@/types"
import toast from "react-hot-toast"
import {
  Search,
  Plus,
  Pencil,
  Eye,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Loader2,
  X,
  Package,
} from "lucide-react"

type PurchaseItemWithLegacy = PurchaseItem & {
  received_qty?: number
}

interface PurchaseWithDetails extends Purchase {
  suppliers: Pick<Supplier, "name" | "contact_person"> | null
  purchase_items: PurchaseItemWithLegacy[]
}

interface PurchaseItemForm {
  product_id: string
  product_name: string
  quantity: number
  unit_cost: number
  tax_rate: number
}

interface PurchaseForm {
  supplier_id: string
  payment_method: string
  notes: string
  items: PurchaseItemForm[]
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    Boolean(error.message && /schema cache|column .* does not exist/i.test(error.message))
  )
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  draft: {
    label: "Draft",
    className: "bg-gray-100 text-gray-800 border-gray-200",
  },
  ordered: {
    label: "Ordered",
    className: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
  received: {
    label: "Received",
    className: "bg-green-100 text-green-800 border-green-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-red-100 text-red-800 border-red-200",
  },
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  mpesa: "M-Pesa",
  card: "Card",
  bank_transfer: "Bank Transfer",
  credit: "Credit",
}

const EMPTY_FORM: PurchaseForm = {
  supplier_id: "",
  payment_method: "cash",
  notes: "",
  items: [],
}

export default function PurchasesPage() {
  const { user, company, branch } = useAuth()
  const [purchases, setPurchases] = useState<PurchaseWithDetails[]>([])
  const [suppliers, setSuppliers] = useState<Pick<Supplier, "id" | "name">[]>([])
  const [products, setProducts] = useState<Pick<Product, "id" | "name" | "sku" | "cost_price" | "tax_rate">[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  const [formOpen, setFormOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [editingPurchase, setEditingPurchase] = useState<PurchaseWithDetails | null>(null)
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseWithDetails | null>(null)
  const [form, setForm] = useState<PurchaseForm>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null)

  const fetchPurchases = useCallback(async () => {
    if (!company?.id || !branch?.id) return
    setLoading(true)

    try {
      const supabase = createClient()
      let query = supabase
        .from("purchases")
        .select(
          `
          *,
          suppliers (name, contact_person),
          purchase_items (*)
        `,
          { count: "exact" }
        )
        .eq("company_id", company.id)
        .eq("branch_id", branch.id)
        .is("deleted_at", null)

      if (search) {
        query = query.ilike("purchase_number", `%${search}%`)
      }

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter)
      }

      const from = (page - 1) * ITEMS_PER_PAGE
      const to = from + ITEMS_PER_PAGE - 1

      const { data, error, count } = await query
        .order("created_at", { ascending: false })
        .range(from, to)

      if (error) throw error

      setPurchases((data as PurchaseWithDetails[]) || [])
      setTotalCount(count || 0)
    } catch (error) {
      toast.error("Failed to load purchases")
      console.error("[Purchases] Failed to load purchases:", error)
    } finally {
      setLoading(false)
    }
  }, [company, branch, search, statusFilter, page])

  const fetchFormData = useCallback(async () => {
    if (!company?.id) return

    try {
      const supabase = createClient()

      const [suppliersRes, productsRes] = await Promise.all([
        supabase
          .from("suppliers")
          .select("id, name")
          .eq("company_id", company.id)
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("name"),
        supabase
          .from("products")
          .select("id, name, sku, cost_price, tax_rate")
          .eq("company_id", company.id)
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("name"),
      ])

      if (suppliersRes.data) setSuppliers(suppliersRes.data)
      if (productsRes.data) setProducts(productsRes.data)
    } catch (error) {
      console.error("[Purchases] Failed to load form data:", error)
    }
  }, [company])

  useEffect(() => {
    fetchPurchases()
  }, [fetchPurchases])

  useEffect(() => {
    setPage(1)
  }, [search, statusFilter])

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE)

  const openCreateForm = () => {
    setEditingPurchase(null)
    setForm(EMPTY_FORM)
    fetchFormData()
    setFormOpen(true)
  }

  const openEditForm = (purchase: PurchaseWithDetails) => {
    if (purchase.status !== "draft") {
      toast.error("Only draft purchases can be edited")
      return
    }
    setEditingPurchase(purchase)
    setForm({
      supplier_id: purchase.supplier_id || "",
      payment_method: purchase.payment_method,
      notes: purchase.notes || "",
      items: purchase.purchase_items.map((item) => ({
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_cost: item.unit_cost,
        tax_rate: item.tax_rate,
      })),
    })
    fetchFormData()
    setFormOpen(true)
  }

  const openDetail = (purchase: PurchaseWithDetails) => {
    setSelectedPurchase(purchase)
    setDetailOpen(true)
  }

  const handleFormOpenChange = (open: boolean) => {
    setFormOpen(open)
    if (!open) {
      setEditingPurchase(null)
      setForm(EMPTY_FORM)
    }
  }

  const addItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { product_id: "", product_name: "", quantity: 1, unit_cost: 0, tax_rate: 16 },
      ],
    }))
  }

  const updateItem = (index: number, field: keyof PurchaseItemForm, value: string | number) => {
    setForm((prev) => {
      const items = [...prev.items]
      items[index] = { ...items[index], [field]: value }

      if (field === "product_id" && typeof value === "string") {
        const product = products.find((p) => p.id === value)
        if (product) {
          items[index].product_name = product.name
          items[index].unit_cost = product.cost_price
          items[index].tax_rate = product.tax_rate
        }
      }

      return { ...prev, items }
    })
  }

  const removeItem = (index: number) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }))
  }

  const calculateFormTotals = () => {
    const subtotal = form.items.reduce((sum, item) => sum + item.quantity * item.unit_cost, 0)
    const taxAmount = form.items.reduce(
      (sum, item) => sum + item.quantity * item.unit_cost * (item.tax_rate / 100),
      0
    )
    return { subtotal, taxAmount, totalAmount: subtotal + taxAmount }
  }

  const insertPurchaseItemsWithFallback = async (
    supabase: ReturnType<typeof createClient>,
    purchaseId: string,
    companyId: string
  ) => {
    // Attempt 1: Standard canonical schema with received_quantity
    const standardItems = form.items.map((item) => ({
      company_id: companyId,
      purchase_id: purchaseId,
      product_id: item.product_id,
      product_name: item.product_name,
      quantity: item.quantity,
      received_quantity: 0,
      unit_cost: item.unit_cost,
      tax_rate: item.tax_rate,
      total: item.quantity * item.unit_cost * (1 + item.tax_rate / 100),
    }))

    let { error } = await supabase.from("purchase_items").insert(standardItems)

    // Attempt 2: Legacy schema with received_qty
    if (isMissingColumnError(error)) {
      const legacyItems = form.items.map((item) => ({
        company_id: companyId,
        purchase_id: purchaseId,
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: item.quantity,
        received_qty: 0,
        unit_cost: item.unit_cost,
        tax_rate: item.tax_rate,
        total: item.quantity * item.unit_cost * (1 + item.tax_rate / 100),
      }))
      const retry = await supabase.from("purchase_items").insert(legacyItems)
      error = retry.error

      // Attempt 3: Omit received column and rely on DB defaults (DEFAULT 0)
      if (isMissingColumnError(error)) {
        const baseItems = form.items.map((item) => ({
          company_id: companyId,
          purchase_id: purchaseId,
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          unit_cost: item.unit_cost,
          tax_rate: item.tax_rate,
          total: item.quantity * item.unit_cost * (1 + item.tax_rate / 100),
        }))
        const retryBase = await supabase.from("purchase_items").insert(baseItems)
        error = retryBase.error
      }
    }

    return error
  }

  const handleSubmit = async () => {
    if (!company?.id || !branch?.id || !user?.id) return

    if (form.items.length === 0) {
      toast.error("Add at least one item")
      return
    }

    const hasInvalidItem = form.items.some((item) => !item.product_id || item.quantity <= 0)
    if (hasInvalidItem) {
      toast.error("Ensure all items have a product and valid quantity")
      return
    }

    setSubmitting(true)

    try {
      const supabase = createClient()
      const { subtotal, taxAmount, totalAmount } = calculateFormTotals()
      const poNumber = editingPurchase?.purchase_number || generateInvoiceNumber("PO")

      const purchaseData = {
        company_id: company.id,
        branch_id: branch.id,
        supplier_id: form.supplier_id || null,
        user_id: user.id,
        purchase_number: poNumber,
        status: "draft" as const,
        payment_method: form.payment_method as Purchase["payment_method"],
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        amount_paid: 0,
        notes: form.notes.trim() || null,
      }

      if (editingPurchase) {
        const { error: deleteError } = await supabase
          .from("purchase_items")
          .delete()
          .eq("purchase_id", editingPurchase.id)

        if (deleteError) throw deleteError

        const { error: updateError } = await supabase
          .from("purchases")
          .update(purchaseData)
          .eq("id", editingPurchase.id)

        if (updateError) throw updateError

        const itemsError = await insertPurchaseItemsWithFallback(
          supabase,
          editingPurchase.id,
          company.id
        )
        if (itemsError) throw itemsError

        toast.success("Purchase order updated")
      } else {
        const { data: newPurchase, error: insertError } = await supabase
          .from("purchases")
          .insert(purchaseData)
          .select()
          .single()

        if (insertError) throw insertError

        const itemsError = await insertPurchaseItemsWithFallback(
          supabase,
          newPurchase.id,
          company.id
        )
        if (itemsError) throw itemsError

        toast.success("Purchase order created")
      }

      setFormOpen(false)
      fetchPurchases()
    } catch (error) {
      console.error("[Purchases] Failed to save purchase order:", error)
      const msg =
        error && typeof error === "object" && "message" in error && typeof error.message === "string"
          ? `Failed to save purchase order: ${error.message}`
          : "Failed to save purchase order"
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const updateStatus = async (purchaseId: string, newStatus: string) => {
    setStatusUpdating(purchaseId)

    try {
      const supabase = createClient()
      const updateData: Record<string, unknown> = { status: newStatus }

      if (newStatus === "received") {
        updateData.received_at = new Date().toISOString()
      }

      const { error } = await supabase
        .from("purchases")
        .update(updateData)
        .eq("id", purchaseId)

      if (error) throw error

      toast.success(`Purchase order ${newStatus}`)
      fetchPurchases()
    } catch (error) {
      toast.error("Failed to update status")
      console.error("[Purchases] Failed to update status:", error)
    } finally {
      setStatusUpdating(null)
    }
  }

  const getNextStatus = (current: string): string | null => {
    switch (current) {
      case "draft":
        return "ordered"
      case "ordered":
        return "received"
      default:
        return null
    }
  }

  const getNextStatusLabel = (current: string): string => {
    switch (current) {
      case "draft":
        return "Mark Ordered"
      case "ordered":
        return "Mark Received"
      default:
        return ""
    }
  }

  return (
    <>
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-lg">Purchase Orders</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-auto">
                  <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search PO #..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-9 w-full sm:w-[200px] pl-8 lg:w-[260px]"
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 flex-1 sm:flex-initial sm:w-[130px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    {PURCHASE_STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" className="h-9" onClick={openCreateForm}>
                  <Plus className="mr-1 h-4 w-4" />
                  New Order
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : purchases.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <ShoppingBag className="mb-3 h-10 w-10 text-muted-foreground/50" />
                <p className="text-sm font-medium text-muted-foreground">No purchase orders found</p>
                <p className="mt-1 text-xs text-muted-foreground/70">
                  {search || statusFilter !== "all"
                    ? "Try adjusting your filters"
                    : "Create your first purchase order to get started"}
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        <th className="pb-3 pr-4">PO #</th>
                        <th className="pb-3 pr-4">Date</th>
                        <th className="pb-3 pr-4">Supplier</th>
                        <th className="pb-3 pr-4 text-right">Items</th>
                        <th className="pb-3 pr-4 text-right">Total</th>
                        <th className="pb-3 pr-4">Payment</th>
                        <th className="pb-3 pr-4">Status</th>
                        <th className="pb-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {purchases.map((purchase) => {
                        const statusCfg = STATUS_CONFIG[purchase.status] || STATUS_CONFIG.draft
                        const itemCount = purchase.purchase_items?.length || 0
                        const nextStatus = getNextStatus(purchase.status)

                        return (
                          <tr
                            key={purchase.id}
                            className="group transition-colors hover:bg-muted/50"
                          >
                            <td className="whitespace-nowrap py-3 pr-4 font-medium">
                              {purchase.purchase_number}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-muted-foreground">
                              {formatDateTime(purchase.created_at)}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4">
                              {purchase.suppliers?.name || "—"}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-right text-muted-foreground">
                              {itemCount}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-right font-medium">
                              {formatCurrency(purchase.total_amount)}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-muted-foreground">
                              {PAYMENT_LABELS[purchase.payment_method] || purchase.payment_method}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4">
                              <Badge
                                className={cn("text-xs border", statusCfg.className)}
                              >
                                {statusCfg.label}
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {nextStatus && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs"
                                    disabled={statusUpdating === purchase.id}
                                    onClick={() => updateStatus(purchase.id, nextStatus)}
                                  >
                                    {statusUpdating === purchase.id ? (
                                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                    ) : null}
                                    {getNextStatusLabel(purchase.status)}
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => openDetail(purchase)}
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                {purchase.status === "draft" && (
                                  <>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      onClick={() => openEditForm(purchase)}
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive"
                                      onClick={() => updateStatus(purchase.id, "cancelled")}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between border-t pt-4">
                    <p className="text-xs text-muted-foreground">
                      Showing {(page - 1) * ITEMS_PER_PAGE + 1} to{" "}
                      {Math.min(page * ITEMS_PER_PAGE, totalCount)} of {totalCount} orders
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="h-8"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        Page {page} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page === totalPages}
                        className="h-8"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={formOpen} onOpenChange={handleFormOpenChange}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingPurchase ? "Edit Purchase Order" : "New Purchase Order"}
            </DialogTitle>
            <DialogDescription>
              {editingPurchase
                ? `Editing ${editingPurchase.purchase_number}`
                : "Create a new purchase order with line items"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Supplier</Label>
                <Select
                  value={form.supplier_id}
                  onValueChange={(val) => setForm((prev) => ({ ...prev, supplier_id: val }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select supplier (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Payment Method</Label>
                <Select
                  value={form.payment_method}
                  onValueChange={(val) => setForm((prev) => ({ ...prev, payment_method: val }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notes</Label>
              <Input
                placeholder="Optional notes"
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Line Items</Label>
                <Button variant="outline" size="sm" onClick={addItem} className="h-7">
                  <Plus className="mr-1 h-3 w-3" />
                  Add Item
                </Button>
              </div>

              {form.items.length === 0 ? (
                <div className="flex flex-col items-center rounded-lg border border-dashed py-8 text-center">
                  <Package className="mb-2 h-8 w-8 text-muted-foreground/50" />
                  <p className="text-xs text-muted-foreground">No items added yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {form.items.map((item, index) => (
                    <div
                      key={index}
                      className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-end"
                    >
                      <div className="flex-1 space-y-1">
                        <Label className="text-xs">Product</Label>
                        <Select
                          value={item.product_id}
                          onValueChange={(val) => updateItem(index, "product_id", val)}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue placeholder="Select product" />
                          </SelectTrigger>
                          <SelectContent>
                            {products.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name} ({p.sku})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-full space-y-1 sm:w-[80px]">
                        <Label className="text-xs">Qty</Label>
                        <Input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(index, "quantity", parseInt(e.target.value) || 0)
                          }
                          className="h-8"
                        />
                      </div>
                      <div className="w-full space-y-1 sm:w-[120px]">
                        <Label className="text-xs">Unit Cost</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_cost}
                          onChange={(e) =>
                            updateItem(index, "unit_cost", parseFloat(e.target.value) || 0)
                          }
                          className="h-8"
                        />
                      </div>
                      <div className="w-full space-y-1 sm:w-[100px]">
                        <Label className="text-xs">Total</Label>
                        <div className="flex h-8 items-center px-3 text-sm font-medium">
                          {formatCurrency(item.quantity * item.unit_cost * (1 + item.tax_rate / 100))}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-destructive"
                        onClick={() => removeItem(index)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {form.items.length > 0 && (
                <div className="space-y-2 border-t pt-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatCurrency(calculateFormTotals().subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Tax</span>
                    <span>{formatCurrency(calculateFormTotals().taxAmount)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-2 text-sm font-semibold">
                    <span>Total</span>
                    <span>{formatCurrency(calculateFormTotals().totalAmount)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingPurchase ? "Update Order" : "Create Order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Purchase Order Details</DialogTitle>
            <DialogDescription>
              {selectedPurchase?.purchase_number} &middot;{" "}
              {selectedPurchase && formatDateTime(selectedPurchase.created_at)}
            </DialogDescription>
          </DialogHeader>

          {selectedPurchase && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Supplier</p>
                  <p className="font-medium">{selectedPurchase.suppliers?.name || "—"}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Payment Method</p>
                  <p className="font-medium">
                    {PAYMENT_LABELS[selectedPurchase.payment_method] || selectedPurchase.payment_method}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Status</p>
                  <Badge
                    className={cn("text-xs border", STATUS_CONFIG[selectedPurchase.status]?.className)}
                  >
                    {STATUS_CONFIG[selectedPurchase.status]?.label || selectedPurchase.status}
                  </Badge>
                </div>
                {selectedPurchase.received_at && (
                  <div>
                    <p className="text-muted-foreground">Received</p>
                    <p className="font-medium">{formatDateTime(selectedPurchase.received_at)}</p>
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-3 text-sm font-medium">Line Items</h4>
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50 text-left text-xs font-medium uppercase text-muted-foreground">
                        <th className="px-3 py-2">Item</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Received</th>
                        <th className="px-3 py-2 text-right">Unit Cost</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {selectedPurchase.purchase_items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-medium">{item.product_name}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">{item.quantity}</td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {item.received_quantity ?? item.received_qty ?? 0}
                          </td>
                          <td className="px-3 py-2 text-right text-muted-foreground">
                            {formatCurrency(item.unit_cost)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium">
                            {formatCurrency(item.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2 border-t pt-4">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatCurrency(selectedPurchase.subtotal)}</span>
                </div>
                {selectedPurchase.tax_amount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Tax</span>
                    <span>{formatCurrency(selectedPurchase.tax_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-2 text-sm font-semibold">
                  <span>Total</span>
                  <span>{formatCurrency(selectedPurchase.total_amount)}</span>
                </div>
              </div>

              {selectedPurchase.notes && (
                <div className="border-t pt-4">
                  <p className="text-xs text-muted-foreground">Notes</p>
                  <p className="mt-1 text-sm">{selectedPurchase.notes}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
