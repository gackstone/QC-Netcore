"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { useCartStore } from "@/stores/cart-store"
import { useDebounce } from "@/hooks/use-debounce"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { cn, formatCurrency } from "@/lib/utils"
import { TAX_RATE } from "@/lib/constants"
import { generateInvoiceNumber } from "@/lib/utils"
import toast from "react-hot-toast"
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  CreditCard,
  Smartphone,
  Banknote,
  Building2,
  User,
  X,
  Keyboard,
  Package,
  Filter,
  ScanBarcode,
} from "lucide-react"
import { MpesaPaymentDialog } from "@/components/ui/mpesa-payment-dialog"
import { BarcodeScanner } from "@/components/scanner/barcode-scanner"
import { ReceiptDialog, type ReceiptData } from "@/components/pos/receipt-dialog"
import type { Product, Category } from "@/types"

export default function POSPage() {
  const { user, branch, company } = useAuth()
  const {
    items,
    paymentMethod,
    addItem,
    removeItem,
    updateQuantity,
    setPaymentMethod,
    clearCart,
    getSubtotal,
    getTaxAmount,
    getTotal,
    getItemCount,
  } = useCartStore()

  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [mpesaDialogOpen, setMpesaDialogOpen] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)
  const [currentReceipt, setCurrentReceipt] = useState<ReceiptData | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const pendingInvoiceRef = useRef<string | null>(null)
  const checkoutIdempotencyKeyRef = useRef<string | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const cartSignature = items
    .map((i) => `${i.product.id}:${i.quantity}:${i.discount}`)
    .join("|")

  useEffect(() => {
    checkoutIdempotencyKeyRef.current = null
  }, [cartSignature, paymentMethod])

  const getOrCreateIdempotencyKey = useCallback(() => {
    if (!checkoutIdempotencyKeyRef.current) {
      checkoutIdempotencyKeyRef.current = crypto.randomUUID()
    }
    return checkoutIdempotencyKeyRef.current
  }, [])

  const debouncedSearch = useDebounce(searchQuery, 200)

  useEffect(() => {
    if (!user) return

    async function fetchData() {
      const supabase = createClient()

      const [productsResult, categoriesResult] = await Promise.all([
        supabase
          .from("products")
          .select("*")
          .eq("company_id", user!.company_id)
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("name"),
        supabase
          .from("categories")
          .select("*")
          .eq("company_id", user!.company_id)
          .is("deleted_at", null)
          .order("sort_order"),
      ])

      setProducts((productsResult.data as Product[]) ?? [])
      setCategories((categoriesResult.data as Category[]) ?? [])
      setLoading(false)
    }

    fetchData()
  }, [user])

  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      !debouncedSearch ||
      product.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      product.sku.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      product.barcode?.toLowerCase().includes(debouncedSearch.toLowerCase())

    const matchesCategory =
      !selectedCategory || product.category_id === selectedCategory

    return matchesSearch && matchesCategory
  })

  const handleBarcodeScan = useCallback(
    async (barcode: string) => {
      if (!user) return

      const normalizedBarcode = barcode.trim().replace(/[\s\-]/g, "").toLowerCase()

      const supabase = createClient()
      const { data: products, error } = await supabase
        .from("products")
        .select("*")
        .eq("company_id", user.company_id)
        .eq("is_active", true)
        .is("deleted_at", null)
        .not("barcode", "is", null)

      if (error || !products) {
        toast.error("Product not found")
        return
      }

      const product = products.find(
        (p) => p.barcode && p.barcode.trim().replace(/[\s\-]/g, "").toLowerCase() === normalizedBarcode
      )

      if (!product) {
        toast.error("Product not found")
        return
      }

      const existingItem = items.find((item) => item.product.id === product.id)
      if (existingItem) {
        updateQuantity(product.id, existingItem.quantity + 1)
        toast.success(`Updated ${product.name} quantity`)
      } else {
        addItem(product as Product)
        toast.success(`Added ${product.name} to cart`)
      }

      setProducts((prev) => {
        const exists = prev.find((p) => p.id === product.id)
        if (exists) return prev
        return [...prev, product as Product]
      })
    },
    [user, items, addItem, updateQuantity]
  )

  const [pendingSaleId, setPendingSaleId] = useState<string | null>(null)

  const createPendingSale = useCallback(async (): Promise<string | null> => {
    if (!user || !branch || !company) return null
    if (items.length === 0) return null

    const supabase = createClient()
    const subtotal = getSubtotal()
    const taxAmount = getTaxAmount(TAX_RATE)
    const total = getTotal(TAX_RATE)
    const invoiceNumber = generateInvoiceNumber("INV")
    pendingInvoiceRef.current = invoiceNumber

    const { data: sale, error: saleError } = await supabase
      .from("sales")
      .insert({
        company_id: user.company_id,
        branch_id: branch.id,
        user_id: user.id,
        invoice_number: invoiceNumber,
        status: "pending",
        payment_method: "mpesa",
        subtotal,
        tax_amount: taxAmount,
        discount_amount: 0,
        total_amount: total,
        amount_paid: 0,
        change_amount: 0,
      })
      .select()
      .single()

    if (saleError) {
      console.error("Failed to create pending sale:", saleError)
      return null
    }

    const saleItems = items.map((item) => ({
      company_id: user.company_id,
      sale_id: sale.id,
      product_id: item.product.id,
      product_name: item.product.name,
      quantity: item.quantity,
      unit_price: item.product.unit_price,
      cost_price: item.product.cost_price,
      tax_rate: item.product.tax_rate,
      discount_amount: item.discount,
      total: item.total,
    }))

    const { error: itemsError } = await supabase.from("sale_items").insert(saleItems)
    if (itemsError) {
      console.error("Failed to create sale items:", itemsError)
      return null
    }

    return sale.id
  }, [items, user, branch, company, getSubtotal, getTaxAmount, getTotal])

  const cancelPendingSale = useCallback(async (saleId: string) => {
    try {
      await fetch("/api/pos/pending-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ sale_id: saleId }),
      })
    } catch {
      // Best-effort cleanup — a stale pending sale is harmless.
    }
  }, [])

  const completeMpesaSale = useCallback(async (saleId: string, mpesaReceipt: string) => {
    if (!user || !branch || !company) return
    if (processing) return

    setProcessing(true)

    try {
      const idempotencyKey = getOrCreateIdempotencyKey()
      const checkoutPayload = {
        branch_id: branch.id,
        sale_id: saleId,
        items: items.map((item) => ({
          product_id: item.product.id,
          product_name: item.product.name,
          quantity: item.quantity,
          unit_price: item.product.unit_price,
          cost_price: item.product.cost_price,
          tax_rate: item.product.tax_rate,
          discount_amount: item.discount,
          total: item.total,
          product: { track_stock: item.product.track_stock },
        })),
        payment_method: "mpesa",
        mpesa_reference: mpesaReceipt,
        amount_paid: getTotal(TAX_RATE),
        change_amount: 0,
        idempotency_key: idempotencyKey,
      }

      const res = await fetch("/api/pos/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(checkoutPayload),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || "M-Pesa checkout failed")
      }

      const ticketRef = data.receipt?.ticketNumber || data.sale?.ticket_number || "Sale Completed"
      toast.success(`Sale completed! Ticket: ${ticketRef}`)
      setCurrentReceipt(data.receipt)
      setReceiptOpen(true)
      checkoutIdempotencyKeyRef.current = null
      clearCart()
      pendingInvoiceRef.current = null
      setPendingSaleId(null)
    } catch (error: unknown) {
      console.error("Sale completion error:", error)
      const errMsg = error instanceof Error ? error.message : "Payment received but failed to complete sale"
      toast.error(errMsg)
    } finally {
      setProcessing(false)
    }
  }, [items, user, branch, company, processing, getOrCreateIdempotencyKey, getTotal, clearCart])

  const createSale = useCallback(async () => {
    if (!user || !branch || !company) return
    if (items.length === 0) return
    if (processing) return

    setProcessing(true)

    try {
      const idempotencyKey = getOrCreateIdempotencyKey()
      const checkoutPayload = {
        branch_id: branch.id,
        items: items.map((item) => ({
          product_id: item.product.id,
          product_name: item.product.name,
          quantity: item.quantity,
          unit_price: item.product.unit_price,
          cost_price: item.product.cost_price,
          tax_rate: item.product.tax_rate,
          discount_amount: item.discount,
          total: item.total,
          product: { track_stock: item.product.track_stock },
        })),
        payment_method: paymentMethod,
        amount_paid: getTotal(TAX_RATE),
        change_amount: 0,
        idempotency_key: idempotencyKey,
      }

      const res = await fetch("/api/pos/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(checkoutPayload),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Checkout failed")
      }

      const ticketRef = data.receipt?.ticketNumber || data.sale?.ticket_number || "Sale Completed"
      toast.success(`Sale completed! Ticket: ${ticketRef}`)
      setCurrentReceipt(data.receipt)
      setReceiptOpen(true)
      checkoutIdempotencyKeyRef.current = null
      clearCart()
    } catch (error: unknown) {
      console.error("Sale error:", error)
      const errMsg = error instanceof Error ? error.message : "Failed to complete sale"
      toast.error(errMsg)
    } finally {
      setProcessing(false)
    }
  }, [items, user, branch, company, processing, paymentMethod, getOrCreateIdempotencyKey, getTotal, clearCart])

  const handleCompleteSale = useCallback(async () => {
    if (processing) return
    if (items.length === 0) {
      toast.error("Cart is empty")
      return
    }
    if (!user || !branch || !company) {
      toast.error("Missing user or branch data")
      return
    }

    if (paymentMethod === "mpesa") {
      const saleId = await createPendingSale()
      if (!saleId) {
        toast.error("Failed to create sale")
        return
      }
      setPendingSaleId(saleId)
      setMpesaDialogOpen(true)
      return
    }

    createSale()
  }, [processing, items, user, branch, company, paymentMethod, createPendingSale, createSale])

  const handleMpesaSuccess = useCallback(
    (mpesaReceipt: string, receipt: ReceiptData | null) => {
      setMpesaDialogOpen(false)
      // The pending sale was already finalized server-side (callback/status
      // route) — stock deducted, ticket issued, receipt built. Never create a
      // second sale here.
      if (receipt) {
        toast.success(`Sale completed! Ticket: ${receipt.ticketNumber || receipt.invoiceNumber}`)
        setCurrentReceipt(receipt)
        setReceiptOpen(true)
        checkoutIdempotencyKeyRef.current = null
        clearCart()
        pendingInvoiceRef.current = null
        setPendingSaleId(null)
      } else if (pendingSaleId) {
        completeMpesaSale(pendingSaleId, mpesaReceipt)
      } else {
        toast.success("Payment received")
        clearCart()
        pendingInvoiceRef.current = null
        setPendingSaleId(null)
      }
    },
    [clearCart, pendingSaleId, completeMpesaSale]
  )

  const handleMpesaFailed = useCallback(() => {
    if (pendingSaleId) {
      cancelPendingSale(pendingSaleId)
    }
    pendingInvoiceRef.current = null
    setPendingSaleId(null)
  }, [pendingSaleId, cancelPendingSale])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === "Escape") {
          ;(e.target as HTMLInputElement).blur()
        }
        return
      }

      switch (e.key) {
        case "F2":
          e.preventDefault()
          handleCompleteSale()
          break
        case "F4":
          e.preventDefault()
          clearCart()
          break
        case "/":
          e.preventDefault()
          searchInputRef.current?.focus()
          break
        case "Escape":
          setShowShortcuts(false)
          break
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleCompleteSale, clearCart])

  const paymentMethods = [
    { value: "cash" as const, label: "Cash", icon: Banknote, color: "bg-green-100 text-green-700 border-green-200" },
    { value: "mpesa" as const, label: "M-Pesa", icon: Smartphone, color: "bg-emerald-100 text-emerald-700 border-emerald-200" },
    { value: "card" as const, label: "Card", icon: CreditCard, color: "bg-blue-100 text-blue-700 border-blue-200" },
    { value: "bank_transfer" as const, label: "Bank", icon: Building2, color: "bg-purple-100 text-purple-700 border-purple-200" },
    { value: "credit" as const, label: "Credit", icon: User, color: "bg-amber-100 text-amber-700 border-amber-200" },
  ]

  const subtotal = getSubtotal()
  const taxAmount = getTaxAmount(TAX_RATE)
  const total = getTotal(TAX_RATE)
  const itemCount = getItemCount()

  return (
    <div className="pos-no-select flex flex-col lg:flex-row bg-background -m-4 md:-m-6 h-[calc(100dvh-3.5rem)] overflow-hidden">
      <div className="flex flex-col lg:flex-row flex-1 min-w-0 overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 border-b shrink-0">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                placeholder="Search products... ( / )"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 sm:h-11"
              />
            </div>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10 sm:h-11 sm:w-11 shrink-0"
              onClick={() => setScannerOpen(true)}
              title="Scan barcode"
            >
              <ScanBarcode className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 hidden sm:inline-flex"
              onClick={() => setShowShortcuts(!showShortcuts)}
              title="Keyboard shortcuts"
            >
              <Keyboard className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2 px-3 sm:px-4 py-2 border-b overflow-x-auto scrollbar-none snap-x shrink-0">
            <Button
              variant={selectedCategory === null ? "default" : "outline"}
              size="sm"
              className="shrink-0 rounded-full"
              onClick={() => setSelectedCategory(null)}
            >
              <Filter className="h-3 w-3 mr-1" />
              All
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat.id}
                variant={selectedCategory === cat.id ? "default" : "outline"}
                size="sm"
                className="shrink-0 rounded-full"
                onClick={() =>
                  setSelectedCategory(selectedCategory === cat.id ? null : cat.id)
                }
              >
                {cat.name}
              </Button>
            ))}
          </div>

          {showShortcuts && (
            <div className="px-4 py-3 bg-muted/50 border-b shrink-0">
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span>
                  <kbd className="rounded bg-background border px-1.5 py-0.5 font-mono text-[10px]">
                    /
                  </kbd>{" "}
                  Search
                </span>
                <span>
                  <kbd className="rounded bg-background border px-1.5 py-0.5 font-mono text-[10px]">
                    F2
                  </kbd>{" "}
                  Pay
                </span>
                <span>
                  <kbd className="rounded bg-background border px-1.5 py-0.5 font-mono text-[10px]">
                    F4
                  </kbd>{" "}
                  Clear Cart
                </span>
                <span>
                  <kbd className="rounded bg-background border px-1.5 py-0.5 font-mono text-[10px]">
                    Esc
                  </kbd>{" "}
                  Close
                </span>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-36 sm:h-40 rounded-xl border bg-card animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground py-12">
                <Package className="h-12 w-12 mb-3 opacity-30" />
                <p className="text-sm">No products found</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3 pb-24 lg:pb-4">
                {filteredProducts.map((product) => {
                  const inCart = items.find((i) => i.product.id === product.id)
                  return (
                    <button
                      key={product.id}
                      onClick={() => addItem(product)}
                      className={cn(
                        "group relative flex flex-col rounded-xl border p-2 sm:p-3 text-left transition-all hover:shadow-md hover:border-primary/50 active:scale-[0.97]",
                        inCart && "border-primary/50 bg-primary/5 ring-1 ring-primary/40"
                      )}
                    >
                      <div className="aspect-[4/3] sm:aspect-square w-full rounded-lg bg-muted flex items-center justify-center mb-1.5 sm:mb-2 overflow-hidden">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground/40" />
                        )}
                      </div>
                      <p className="text-xs sm:text-sm font-medium line-clamp-2 leading-tight">
                        {product.name}
                      </p>
                      <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5 truncate">
                        {product.sku}
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-primary mt-auto pt-1 whitespace-nowrap">
                        {formatCurrency(product.unit_price)}
                      </p>
                      {inCart && (
                        <Badge
                          className="absolute -top-1.5 -right-1.5 h-5 min-w-5 rounded-full text-[10px] px-1 flex items-center justify-center bg-primary text-primary-foreground border-primary"
                        >
                          {inCart.quantity}
                        </Badge>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Desktop Cart Panel (>= 1024px) */}
        <div className="hidden lg:flex w-[380px] shrink-0 border-l flex-col bg-card">
          <div className="px-4 py-3 border-b flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              <h2 className="text-sm font-semibold">Current Order</h2>
            </div>
            {items.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="min-h-[44px] text-xs text-destructive hover:text-destructive"
                onClick={clearCart}
              >
                Clear
              </Button>
            )}
          </div>

          <ScrollArea className="flex-1">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-16 text-muted-foreground">
                <ShoppingCart className="h-10 w-10 mb-3 opacity-30" />
                <p className="text-sm">Cart is empty</p>
                <p className="text-xs mt-1">Click products to add</p>
              </div>
            ) : (
              <div className="divide-y">
                {items.map((item) => (
                  <div key={item.product.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatCurrency(item.product.unit_price)} each
                        </p>
                      </div>
                      <p className="text-sm font-semibold whitespace-nowrap">
                        {formatCurrency(item.total)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-11 w-11"
                          onClick={() =>
                            updateQuantity(item.product.id, item.quantity - 1)
                          }
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="w-8 text-center text-sm font-medium">
                          {item.quantity}
                        </span>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-11 w-11"
                          onClick={() =>
                            updateQuantity(item.product.id, item.quantity + 1)
                          }
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 text-destructive hover:text-destructive"
                        onClick={() => removeItem(item.product.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>

          <div className="border-t">
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Subtotal ({itemCount} items)</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">VAT ({TAX_RATE}%)</span>
                <span>{formatCurrency(taxAmount)}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between text-base font-bold">
                <span>Total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>

            <div className="px-4 pb-2">
              <p className="text-xs text-muted-foreground mb-2">Payment Method</p>
              <div className="grid grid-cols-5 gap-1.5">
                {paymentMethods.map((method) => {
                  const Icon = method.icon
                  return (
                    <button
                      key={method.value}
                      onClick={() => setPaymentMethod(method.value)}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1 rounded-lg border min-h-[44px] p-2 text-[10px] font-medium transition-all",
                        paymentMethod === method.value
                          ? method.color + " border-2"
                          : "text-muted-foreground hover:bg-muted"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {method.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="px-4 pb-4 pt-2">
              <Button
                className="w-full h-12 text-base font-semibold"
                size="lg"
                onClick={handleCompleteSale}
                disabled={items.length === 0 || processing}
              >
                {processing ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                    Processing...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Banknote className="h-5 w-5" />
                    Complete Sale — {formatCurrency(total)}
                  </span>
                )}
              </Button>
              <p className="text-center text-[10px] text-muted-foreground mt-2">
                Press{" "}
                <kbd className="rounded bg-muted border px-1 py-0.5 font-mono text-[9px]">
                  F2
                </kbd>{" "}
                to pay
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Floating Cart Summary Bar (< 1024px) */}
      {items.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 p-3 bg-card/95 backdrop-blur-md border-t border-border shadow-2xl safe-bottom">
          <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
            <button
              type="button"
              onClick={() => setMobileCartOpen(true)}
              className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
            >
              <div className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <ShoppingCart className="h-5 w-5" />
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive text-[11px] font-bold text-destructive-foreground px-1">
                  {itemCount}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground font-medium">Order Total</p>
                <p className="text-sm font-bold text-foreground truncate">{formatCurrency(total)}</p>
              </div>
            </button>
            <Button
              size="default"
              className="h-11 px-5 font-semibold shadow-md cursor-pointer"
              onClick={() => setMobileCartOpen(true)}
            >
              View Order
            </Button>
          </div>
        </div>
      )}

      {/* Mobile Order Sheet Drawer (< 1024px) */}
      {mobileCartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Current Order"
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/60 backdrop-blur-xs animate-in fade-in"
        >
          <div
            className="fixed inset-0"
            onClick={() => setMobileCartOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex max-h-[88dvh] flex-col rounded-t-2xl border-t bg-card shadow-2xl animate-in slide-in-from-bottom duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">Current Order ({itemCount})</h2>
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2 text-xs text-destructive hover:text-destructive cursor-pointer"
                    onClick={clearCart}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 text-muted-foreground cursor-pointer"
                  onClick={() => setMobileCartOpen(false)}
                  aria-label="Close cart"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto px-4 divide-y">
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <ShoppingCart className="h-10 w-10 mb-3 opacity-30" />
                  <p className="text-sm">Cart is empty</p>
                </div>
              ) : (
                items.map((item) => (
                  <div key={item.product.id} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{item.product.name}</p>
                        <p className="text-xs text-muted-foreground">{formatCurrency(item.product.unit_price)} each</p>
                      </div>
                      <p className="text-sm font-semibold whitespace-nowrap">{formatCurrency(item.total)}</p>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-10 w-10 cursor-pointer"
                          onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </Button>
                        <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-10 w-10 cursor-pointer"
                          onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 text-destructive hover:text-destructive cursor-pointer"
                        onClick={() => removeItem(item.product.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Totals & Payment & Action */}
            <div className="border-t bg-muted/20 p-4 space-y-3 shrink-0 safe-bottom">
              <div className="space-y-1.5 text-xs sm:text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal ({itemCount} items)</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>VAT ({TAX_RATE}%)</span>
                  <span>{formatCurrency(taxAmount)}</span>
                </div>
                <Separator />
                <div className="flex justify-between text-base font-bold text-foreground pt-1">
                  <span>Total</span>
                  <span>{formatCurrency(total)}</span>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] text-muted-foreground">Payment Method</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {paymentMethods.map((method) => {
                    const Icon = method.icon
                    return (
                      <button
                        key={method.value}
                        onClick={() => setPaymentMethod(method.value)}
                        className={cn(
                          "flex flex-col items-center justify-center gap-1 rounded-lg border min-h-[44px] p-2 text-[10px] font-medium transition-all cursor-pointer",
                          paymentMethod === method.value
                            ? method.color + " border-2"
                            : "text-muted-foreground hover:bg-muted"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        {method.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <Button
                className="w-full h-12 text-base font-semibold shadow-md cursor-pointer"
                size="lg"
                onClick={async () => {
                  await handleCompleteSale()
                  setMobileCartOpen(false)
                }}
                disabled={items.length === 0 || processing}
              >
                {processing ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                    Processing...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Banknote className="h-5 w-5" />
                    Complete Sale — {formatCurrency(total)}
                  </span>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      <MpesaPaymentDialog
        open={mpesaDialogOpen}
        onOpenChange={setMpesaDialogOpen}
        amount={total}
        accountReference={pendingInvoiceRef.current || "POS Sale"}
        saleId={pendingSaleId}
        onPaymentSuccess={handleMpesaSuccess}
        onPaymentFailed={handleMpesaFailed}
      />

      <BarcodeScanner
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onScan={handleBarcodeScan}
        title="Scan Product"
        description="Point your camera at a product barcode"
      />

      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        receipt={currentReceipt}
        onNewSale={() => {
          clearCart()
          setCurrentReceipt(null)
        }}
      />
    </div>
  )
}
