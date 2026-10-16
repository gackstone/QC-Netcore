"use client"

import { useState } from "react"
import { useDemoStore, type DemoProduct } from "@/stores/demo-store"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { cn, formatCurrency } from "@/lib/utils"
import {
  Search, Plus, Minus, Trash2, ShoppingCart, CreditCard,
  Smartphone, Banknote, X, Check, Receipt,
} from "lucide-react"

const CATEGORIES = ["All", "Electronics", "Accessories", "Computers", "Mobile"]

export default function DemoPOSPage() {
  const store = useDemoStore()
  const [search, setSearch] = useState("")
  const [selectedCat, setSelectedCat] = useState("All")
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [cashReceived, setCashReceived] = useState("")
  const [mpesaPhone, setMpesaPhone] = useState("")
  const [processing, setProcessing] = useState(false)
  const [successSale, setSuccessSale] = useState<ReturnType<typeof store.completeSale>>(null)
  const [showReceipt, setShowReceipt] = useState(false)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)

  const filtered = store.products.filter((p) => {
    const matchesSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase())
    const matchesCat = selectedCat === "All" || p.category === selectedCat
    return matchesSearch && matchesCat && p.stock > 0
  })

  const subtotal = store.cart.reduce((s, c) => s + c.product.price * c.quantity, 0)
  const discount = Math.round(subtotal * store.discountPercent / 100)
  const total = subtotal - discount
  const customer = store.customers.find((c) => c.id === store.selectedCustomerId)

  const handlePay = async () => {
    if (store.paymentMethod === "cash") {
      const received = parseFloat(cashReceived) || 0
      if (received < total) return
    }
    setProcessing(true)
    await new Promise((r) => setTimeout(r, 1500))
    const sale = store.completeSale()
    setProcessing(false)
    if (sale) {
      setSuccessSale(sale)
      setPaymentOpen(false)
      setCashReceived("")
      setMpesaPhone("")
    }
  }

  const newSale = () => {
    setSuccessSale(null)
    setShowReceipt(false)
  }

  if (successSale) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="bg-card border rounded-xl p-8 w-full max-w-md text-center shadow-lg">
          {showReceipt ? (
            <>
              <div className="text-left border rounded-lg p-4 mb-4 text-sm space-y-2">
                <p className="text-center font-bold text-base">Quantum POS</p>
                <p className="text-center text-xs text-muted-foreground">Quantum Electronics</p>
                <Separator />
                <div className="flex justify-between"><span>Receipt</span><span className="font-mono">{successSale.invoice}</span></div>
                <div className="flex justify-between"><span>Date</span><span>{successSale.date}</span></div>
                <div className="flex justify-between"><span>Cashier</span><span>Demo Cashier</span></div>
                <div className="flex justify-between"><span>Customer</span><span>{successSale.customer}</span></div>
                <Separator />
                {successSale.items.map((item, i) => (
                  <div key={i} className="flex justify-between">
                    <span>{item.name} x{item.qty}</span>
                    <span>{formatCurrency(item.total)}</span>
                  </div>
                ))}
                <Separator />
                <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(successSale.subtotal)}</span></div>
                {successSale.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{formatCurrency(successSale.discount)}</span></div>}
                <div className="flex justify-between font-bold text-base"><span>Total</span><span>{formatCurrency(successSale.total)}</span></div>
                <div className="flex justify-between"><span>Payment</span><span>{successSale.payment}</span></div>
                <Separator />
                <p className="text-center text-xs text-muted-foreground">Thank you for shopping with us.</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => window.print()}>Print Receipt</Button>
                <Button className="flex-1" onClick={newSale}>New Sale</Button>
              </div>
            </>
          ) : (
            <>
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-100 dark:bg-green-900">
                <Check className="h-7 w-7 text-green-600 dark:text-green-400" />
              </div>
              <h2 className="text-xl font-bold mb-1">Payment Successful</h2>
              <p className="text-sm text-muted-foreground mb-4">{successSale.payment} &middot; {successSale.invoice}</p>
              <div className="text-3xl font-bold mb-2">{formatCurrency(successSale.total)}</div>
              <p className="text-sm text-muted-foreground mb-6">{successSale.customer}</p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setShowReceipt(true)}>
                  <Receipt className="h-4 w-4 mr-2" /> View Receipt
                </Button>
                <Button className="flex-1" onClick={newSale}>New Sale</Button>
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="pos-no-select flex gap-4 h-[calc(100vh-7rem)]">
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex items-center gap-3 mb-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-11" />
          </div>
          <div className="flex gap-1.5 overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <Button key={cat} variant={selectedCat === cat ? "default" : "outline"} size="sm" className="rounded-full shrink-0" onClick={() => setSelectedCat(cat)}>
                {cat}
              </Button>
            ))}
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pb-20 lg:pb-0">
            {filtered.map((product) => {
              const inCart = store.cart.find((c) => c.product.id === product.id)
              return (
                <button
                  key={product.id}
                  onClick={() => store.addToCart(product)}
                  className={cn(
                    "group relative flex flex-col rounded-xl border p-3 text-left transition-all hover:shadow-md hover:border-primary/50 active:scale-[0.97]",
                    inCart && "border-primary/50 bg-primary/5"
                  )}
                >
                  <div className="aspect-square w-full rounded-lg flex items-center justify-center mb-2 text-4xl" style={{ backgroundColor: product.color + "15" }}>
                    {product.emoji}
                  </div>
                  <p className="text-sm font-medium line-clamp-2 leading-tight">{product.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{product.sku}</p>
                  <p className="text-sm font-bold mt-auto pt-1">{formatCurrency(product.price)}</p>
                  {inCart && (
                    <Badge className="absolute -top-1.5 -right-1.5 h-5 min-w-5 rounded-full text-[10px] px-1">{inCart.quantity}</Badge>
                  )}
                </button>
              )
            })}
          </div>
        </ScrollArea>
      </div>

      {/* Mobile Cart Button */}
      {store.cart.length > 0 && !mobileCartOpen && (
        <button
          onClick={() => setMobileCartOpen(true)}
          className="lg:hidden fixed bottom-4 right-4 left-4 z-50 flex items-center justify-between gap-3 rounded-xl bg-primary text-primary-foreground px-5 py-3.5 min-h-[48px] shadow-lg active:scale-[0.98] transition-transform"
        >
          <div className="flex items-center gap-3">
            <ShoppingCart className="h-5 w-5" />
            <span className="font-semibold">{store.cart.reduce((s, c) => s + c.quantity, 0)} items</span>
          </div>
          <span className="font-bold text-lg">{formatCurrency(total)}</span>
        </button>
      )}

      {/* Mobile Cart Drawer */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileCartOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 max-h-[85vh] bg-card rounded-t-2xl flex flex-col shadow-xl">
            <div className="px-4 py-3 border-b flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4" />
                <h2 className="text-sm font-semibold">Current Order</h2>
                <Badge className="text-[10px]">{store.cart.reduce((s, c) => s + c.quantity, 0)}</Badge>
              </div>
              <div className="flex items-center gap-2">
                {store.cart.length > 0 && (
                  <Button variant="ghost" size="sm" className="min-h-[44px] text-xs text-destructive" onClick={store.clearCart}>Clear</Button>
                )}
                <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => setMobileCartOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <ScrollArea className="flex-1 overflow-y-auto">
              {store.cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                  <ShoppingCart className="h-10 w-10 mb-3 opacity-30" />
                  <p className="text-sm">Cart is empty</p>
                </div>
              ) : (
                <div className="divide-y">
                  {store.cart.map((item) => (
                    <div key={item.product.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{item.product.name}</p>
                          <p className="text-xs text-muted-foreground">{formatCurrency(item.product.price)} each</p>
                        </div>
                        <p className="text-sm font-semibold">{formatCurrency(item.product.price * item.quantity)}</p>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-1">
                          <Button variant="outline" size="icon" className="h-11 w-11" onClick={() => store.updateCartQty(item.product.id, item.quantity - 1)}>
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                          <Button variant="outline" size="icon" className="h-11 w-11" onClick={() => store.updateCartQty(item.product.id, item.quantity + 1)}>
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Button variant="ghost" size="icon" className="h-11 w-11 text-destructive" onClick={() => store.removeFromCart(item.product.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>

            <div className="border-t shrink-0">
              <div className="px-4 py-2">
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-muted-foreground">Customer</span>
                  <select className="text-sm font-medium bg-transparent border-none text-right cursor-pointer" value={store.selectedCustomerId} onChange={(e) => store.setSelectedCustomer(e.target.value)}>
                    {store.customers.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                  </select>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Discount (%)</span>
                  <Input type="number" min="0" max="100" className="w-20 h-7 text-right text-sm" value={store.discountPercent || ""} onChange={(e) => store.setDiscount(parseFloat(e.target.value) || 0)} placeholder="0" />
                </div>
              </div>
              <Separator />
              <div className="px-4 py-3 space-y-1">
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
                {store.discountPercent > 0 && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Discount ({store.discountPercent}%)</span><span className="text-destructive">-{formatCurrency(discount)}</span></div>}
                <Separator />
                <div className="flex justify-between text-base font-bold"><span>Total</span><span>{formatCurrency(total)}</span></div>
              </div>

              {!paymentOpen ? (
                <div className="px-4 pb-4">
                  <Button className="w-full h-12 text-base" onClick={() => setPaymentOpen(true)}>
                    <Banknote className="h-5 w-5 mr-2" /> Pay &mdash; {formatCurrency(total)}
                  </Button>
                </div>
              ) : (
                <div className="px-4 pb-4 space-y-3">
                  <p className="text-xs text-muted-foreground font-semibold uppercase">Payment Method</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { value: "cash" as const, label: "Cash", icon: Banknote },
                      { value: "card" as const, label: "Card", icon: CreditCard },
                      { value: "mpesa" as const, label: "M-Pesa", icon: Smartphone },
                    ]).map((m) => (
                      <button key={m.value} onClick={() => store.setPaymentMethod(m.value)} className={cn(
                        "flex flex-col items-center gap-1 rounded-lg border p-2 text-[10px] font-medium transition-all",
                        store.paymentMethod === m.value ? "bg-primary/10 border-primary/30 text-primary" : "text-muted-foreground hover:bg-muted"
                      )}>
                        <m.icon className="h-4 w-4" />
                        {m.label}
                      </button>
                    ))}
                  </div>
                  {store.paymentMethod === "cash" && (
                    <div className="space-y-2">
                      <div className="space-y-1"><label className="text-xs text-muted-foreground">Amount Due</label><p className="text-lg font-bold">{formatCurrency(total)}</p></div>
                      <div className="space-y-1"><label className="text-xs text-muted-foreground">Amount Received</label><Input type="number" placeholder="0" value={cashReceived} onChange={(e) => setCashReceived(e.target.value)} autoFocus /></div>
                      {parseFloat(cashReceived) >= total && <div className="flex justify-between text-sm p-2 rounded-lg bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300"><span>Change</span><span className="font-bold">{formatCurrency(parseFloat(cashReceived) - total)}</span></div>}
                    </div>
                  )}
                  {store.paymentMethod === "mpesa" && <div className="space-y-2"><label className="text-xs text-muted-foreground">M-Pesa Phone Number</label><Input placeholder="07XXXXXXXX" value={mpesaPhone} onChange={(e) => setMpesaPhone(e.target.value)} /></div>}
                  {store.paymentMethod === "card" && <p className="text-xs text-muted-foreground p-2 rounded-lg bg-muted">Simulated card payment. Click Pay to complete.</p>}
                  <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => setPaymentOpen(false)}>Cancel</Button>
                    <Button className="flex-1" onClick={handlePay} disabled={processing || (store.paymentMethod === "cash" && (parseFloat(cashReceived) || 0) < total)}>
                      {processing ? <span className="flex items-center gap-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />Processing...</span> : <>{store.paymentMethod === "mpesa" ? <Smartphone className="h-4 w-4 mr-2" /> : <Banknote className="h-4 w-4 mr-2" />}Pay {formatCurrency(total)}</>}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="w-[360px] border-l flex flex-col bg-card shrink-0 max-lg:hidden">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4" />
            <h2 className="text-sm font-semibold">Current Order</h2>
          </div>
          {store.cart.length > 0 && (
            <Button variant="ghost" size="sm" className="min-h-[44px] text-xs text-destructive" onClick={store.clearCart}>Clear</Button>
          )}
        </div>

        <ScrollArea className="flex-1">
          {store.cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-16 text-muted-foreground">
              <ShoppingCart className="h-10 w-10 mb-3 opacity-30" />
              <p className="text-sm">Cart is empty</p>
            </div>
          ) : (
            <div className="divide-y">
              {store.cart.map((item) => (
                <div key={item.product.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.product.name}</p>
                      <p className="text-xs text-muted-foreground">{formatCurrency(item.product.price)} each</p>
                    </div>
                    <p className="text-sm font-semibold">{formatCurrency(item.product.price * item.quantity)}</p>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="icon" className="h-11 w-11" onClick={() => store.updateCartQty(item.product.id, item.quantity - 1)}>
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                      <Button variant="outline" size="icon" className="h-11 w-11" onClick={() => store.updateCartQty(item.product.id, item.quantity + 1)}>
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <Button variant="ghost" size="icon" className="h-11 w-11 text-destructive" onClick={() => store.removeFromCart(item.product.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        <div className="border-t">
          <div className="px-4 py-2">
            <div className="flex items-center justify-between text-sm mb-1">
              <span className="text-muted-foreground">Customer</span>
              <select
                className="text-sm font-medium bg-transparent border-none text-right cursor-pointer min-h-[44px]"
                value={store.selectedCustomerId}
                onChange={(e) => store.setSelectedCustomer(e.target.value)}
              >
                {store.customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between text-sm mb-1">
              <span className="text-muted-foreground">Discount (%)</span>
              <Input
                type="number"
                min="0"
                max="100"
                className="w-20 h-9 text-right text-sm"
                value={store.discountPercent || ""}
                onChange={(e) => store.setDiscount(parseFloat(e.target.value) || 0)}
                placeholder="0"
              />
            </div>
          </div>
          <Separator />
          <div className="px-4 py-3 space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            {store.discountPercent > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Discount ({store.discountPercent}%)</span>
                <span className="text-destructive">-{formatCurrency(discount)}</span>
              </div>
            )}
            <Separator />
            <div className="flex justify-between text-base font-bold">
              <span>Total</span>
              <span>{formatCurrency(total)}</span>
            </div>
          </div>

          {!paymentOpen ? (
            <div className="px-4 pb-4">
              <Button className="w-full h-12 text-base" disabled={store.cart.length === 0} onClick={() => setPaymentOpen(true)}>
                <Banknote className="h-5 w-5 mr-2" /> Pay &mdash; {formatCurrency(total)}
              </Button>
            </div>
          ) : (
            <div className="px-4 pb-4 space-y-3">
              <p className="text-xs text-muted-foreground font-semibold uppercase">Payment Method</p>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { value: "cash" as const, label: "Cash", icon: Banknote },
                  { value: "card" as const, label: "Card", icon: CreditCard },
                  { value: "mpesa" as const, label: "M-Pesa", icon: Smartphone },
                ]).map((m) => (
                  <button
                    key={m.value}
                    onClick={() => store.setPaymentMethod(m.value)}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-lg border min-h-[44px] p-2 text-[10px] font-medium transition-all",
                      store.paymentMethod === m.value
                        ? "bg-primary/10 border-primary/30 text-primary"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    <m.icon className="h-4 w-4" />
                    {m.label}
                  </button>
                ))}
              </div>

              {store.paymentMethod === "cash" && (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Amount Due</label>
                    <p className="text-lg font-bold">{formatCurrency(total)}</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Amount Received</label>
                    <Input
                      type="number"
                      placeholder="0"
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      autoFocus
                    />
                  </div>
                  {parseFloat(cashReceived) >= total && (
                    <div className="flex justify-between text-sm p-2 rounded-lg bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300">
                      <span>Change</span>
                      <span className="font-bold">{formatCurrency(parseFloat(cashReceived) - total)}</span>
                    </div>
                  )}
                </div>
              )}

              {store.paymentMethod === "mpesa" && (
                <div className="space-y-2">
                  <label className="text-xs text-muted-foreground">M-Pesa Phone Number</label>
                  <Input placeholder="07XXXXXXXX" value={mpesaPhone} onChange={(e) => setMpesaPhone(e.target.value)} />
                </div>
              )}

              {store.paymentMethod === "card" && (
                <p className="text-xs text-muted-foreground p-2 rounded-lg bg-muted">Simulated card payment. Click Pay to complete.</p>
              )}

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setPaymentOpen(false)}>Cancel</Button>
                <Button
                  className="flex-1"
                  onClick={handlePay}
                  disabled={processing || (store.paymentMethod === "cash" && (parseFloat(cashReceived) || 0) < total)}
                >
                  {processing ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                      Processing...
                    </span>
                  ) : (
                    <>
                      {store.paymentMethod === "mpesa" ? <Smartphone className="h-4 w-4 mr-2" /> : <Banknote className="h-4 w-4 mr-2" />}
                      Pay {formatCurrency(total)}
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
