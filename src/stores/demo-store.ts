import { create } from "zustand"

export interface DemoProduct {
  id: string
  name: string
  sku: string
  category: string
  price: number
  cost: number
  stock: number
  minStock: number
  status: "in_stock" | "low_stock" | "out_of_stock"
  color: string
  emoji: string
}

export interface DemoCustomer {
  id: string
  name: string
  phone: string
  email: string
  orders: number
  totalSpent: number
  lastPurchase: string
}

export interface DemoCartItem {
  product: DemoProduct
  quantity: number
}

export interface DemoSale {
  id: string
  invoice: string
  customer: string
  items: { name: string; qty: number; price: number; total: number }[]
  subtotal: number
  discount: number
  total: number
  payment: string
  status: string
  date: string
}

export interface DemoExpense {
  id: string
  category: string
  description: string
  amount: number
  date: string
}

export interface DemoStaff {
  id: string
  name: string
  role: string
  email: string
  status: string
}

export const INITIAL_PRODUCTS: DemoProduct[] = [
  { id: "p1", name: "Wireless Headphones", sku: "WH-001", category: "Electronics", price: 5200, cost: 3200, stock: 24, minStock: 5, status: "in_stock", color: "#3b82f6", emoji: "\uD83C\uDFA7" },
  { id: "p2", name: "Smart Watch", sku: "SW-002", category: "Electronics", price: 8500, cost: 5200, stock: 8, minStock: 5, status: "low_stock", color: "#6366f1", emoji: "\u231A" },
  { id: "p3", name: "Bluetooth Speaker", sku: "BS-003", category: "Accessories", price: 3300, cost: 1800, stock: 32, minStock: 5, status: "in_stock", color: "#10b981", emoji: "\uD83D\uDD0A" },
  { id: "p4", name: "Gaming Mouse", sku: "GM-004", category: "Accessories", price: 2100, cost: 1100, stock: 45, minStock: 5, status: "in_stock", color: "#f59e0b", emoji: "\uD83D\uDDB1\uFE0F" },
  { id: "p5", name: "Keyboard", sku: "KB-005", category: "Accessories", price: 2750, cost: 1500, stock: 18, minStock: 5, status: "in_stock", color: "#8b5cf6", emoji: "\u2328\uFE0F" },
  { id: "p6", name: "USB Cable", sku: "UC-006", category: "Accessories", price: 450, cost: 150, stock: 120, minStock: 20, status: "in_stock", color: "#64748b", emoji: "\uD83D\uDD0C" },
  { id: "p7", name: "Laptop Stand", sku: "LS-007", category: "Computers", price: 3500, cost: 2000, stock: 15, minStock: 5, status: "in_stock", color: "#0ea5e9", emoji: "\uD83D\uDCBB" },
  { id: "p8", name: "Power Bank", sku: "PB-008", category: "Mobile", price: 2800, cost: 1600, stock: 3, minStock: 5, status: "low_stock", color: "#ef4444", emoji: "\uD83D\uDD0B" },
  { id: "p9", name: "Phone Charger", sku: "PC-009", category: "Mobile", price: 1200, cost: 600, stock: 0, minStock: 10, status: "out_of_stock", color: "#f97316", emoji: "\uD83E\uDEAB" },
  { id: "p10", name: "Monitor", sku: "MN-010", category: "Computers", price: 28000, cost: 18000, stock: 6, minStock: 3, status: "in_stock", color: "#06b6d4", emoji: "\uD83D\uDDA5\uFE0F" },
  { id: "p11", name: "Webcam", sku: "WC-011", category: "Computers", price: 4200, cost: 2500, stock: 12, minStock: 5, status: "in_stock", color: "#14b8a6", emoji: "\uD83D\uDCF7" },
  { id: "p12", name: "Earbuds", sku: "EB-012", category: "Electronics", price: 1800, cost: 900, stock: 40, minStock: 10, status: "in_stock", color: "#a855f7", emoji: "\uD83C\uDFA7" },
]

export const INITIAL_CUSTOMERS: DemoCustomer[] = [
  { id: "c1", name: "Walk-in Customer", phone: "\u2014", email: "", orders: 0, totalSpent: 0, lastPurchase: "\u2014" },
  { id: "c2", name: "John Kamau", phone: "0712 345 678", email: "john@email.com", orders: 12, totalSpent: 48500, lastPurchase: "Aug 8, 2026" },
  { id: "c3", name: "Mary Wanjiku", phone: "0722 345 678", email: "mary@email.com", orders: 8, totalSpent: 26200, lastPurchase: "Aug 7, 2026" },
  { id: "c4", name: "Peter Mutua", phone: "0799 345 678", email: "peter@email.com", orders: 17, totalSpent: 72800, lastPurchase: "Aug 9, 2026" },
  { id: "c5", name: "Brian Otieno", phone: "0711 345 678", email: "brian@email.com", orders: 5, totalSpent: 15200, lastPurchase: "Aug 5, 2026" },
  { id: "c6", name: "Jane Wanjiru", phone: "0733 345 678", email: "jane@email.com", orders: 9, totalSpent: 34100, lastPurchase: "Aug 6, 2026" },
]

export const INITIAL_EXPENSES: DemoExpense[] = [
  { id: "e1", category: "Rent", description: "Monthly shop rent", amount: 15000, date: "Aug 1, 2026" },
  { id: "e2", category: "Transport", description: "Delivery to customer", amount: 7500, date: "Aug 5, 2026" },
  { id: "e3", category: "Utilities", description: "Electricity bill", amount: 8000, date: "Aug 3, 2026" },
  { id: "e4", category: "Supplies", description: "Packaging materials", amount: 12000, date: "Aug 4, 2026" },
]

export const INITIAL_STAFF: DemoStaff[] = [
  { id: "st1", name: "Admin", role: "Administrator", email: "admin@quantumpos.co.ke", status: "Active" },
  { id: "st2", name: "Demo Cashier", role: "Cashier", email: "cashier@quantumpos.co.ke", status: "Active" },
  { id: "st3", name: "Manager", role: "Manager", email: "manager@quantumpos.co.ke", status: "Active" },
]

export function makeInitialSales(): DemoSale[] {
  return [
    { id: "s1", invoice: "DEMO-1028", customer: "John Kamau", items: [{ name: "Wireless Headphones", qty: 1, price: 5200, total: 5200 }], subtotal: 5200, discount: 0, total: 5200, payment: "M-Pesa", status: "Completed", date: "Aug 9, 2026" },
    { id: "s2", invoice: "DEMO-1027", customer: "Mary Wanjiku", items: [{ name: "USB Cable", qty: 2, price: 450, total: 900 }, { name: "Phone Charger", qty: 1, price: 1200, total: 1200 }], subtotal: 2100, discount: 50, total: 2050, payment: "Card", status: "Completed", date: "Aug 9, 2026" },
    { id: "s3", invoice: "DEMO-1026", customer: "Peter Mutua", items: [{ name: "Smart Watch", qty: 1, price: 8500, total: 8500 }], subtotal: 8500, discount: 0, total: 8500, payment: "Cash", status: "Completed", date: "Aug 8, 2026" },
    { id: "s4", invoice: "DEMO-1025", customer: "Brian Otieno", items: [{ name: "Gaming Mouse", qty: 1, price: 2100, total: 2100 }, { name: "Keyboard", qty: 1, price: 2750, total: 2750 }], subtotal: 4850, discount: 0, total: 4850, payment: "M-Pesa", status: "Completed", date: "Aug 8, 2026" },
    { id: "s5", invoice: "DEMO-1024", customer: "Jane Wanjiru", items: [{ name: "Bluetooth Speaker", qty: 1, price: 3300, total: 3300 }], subtotal: 3300, discount: 0, total: 3300, payment: "Cash", status: "Completed", date: "Aug 7, 2026" },
    { id: "s6", invoice: "DEMO-1023", customer: "John Kamau", items: [{ name: "Laptop Stand", qty: 1, price: 3500, total: 3500 }, { name: "USB Cable", qty: 3, price: 450, total: 1350 }], subtotal: 4850, discount: 0, total: 4850, payment: "Card", status: "Completed", date: "Aug 7, 2026" },
    { id: "s7", invoice: "DEMO-1022", customer: "Peter Mutua", items: [{ name: "Monitor", qty: 1, price: 28000, total: 28000 }], subtotal: 28000, discount: 1000, total: 27000, payment: "M-Pesa", status: "Completed", date: "Aug 6, 2026" },
  ]
}

function calcStatus(stock: number, minStock: number): DemoProduct["status"] {
  if (stock === 0) return "out_of_stock"
  if (stock <= minStock) return "low_stock"
  return "in_stock"
}

interface DemoState {
  products: DemoProduct[]
  customers: DemoCustomer[]
  sales: DemoSale[]
  expenses: DemoExpense[]
  staff: DemoStaff[]
  cart: DemoCartItem[]
  selectedCustomerId: string
  discountPercent: number
  paymentMethod: "cash" | "card" | "mpesa"

  setPaymentMethod: (m: "cash" | "card" | "mpesa") => void
  setSelectedCustomer: (id: string) => void
  setDiscount: (d: number) => void
  addToCart: (product: DemoProduct) => void
  removeFromCart: (productId: string) => void
  updateCartQty: (productId: string, qty: number) => void
  clearCart: () => void
  completeSale: () => DemoSale | null
  addExpense: (e: Omit<DemoExpense, "id">) => void
  addCustomer: (c: Omit<DemoCustomer, "id" | "orders" | "totalSpent" | "lastPurchase">) => void
  addProduct: (p: Omit<DemoProduct, "id" | "status">) => void
  resetDemo: () => void
}

export const useDemoStore = create<DemoState>((set, get) => ({
  products: [...INITIAL_PRODUCTS],
  customers: [...INITIAL_CUSTOMERS],
  sales: makeInitialSales(),
  expenses: [...INITIAL_EXPENSES],
  staff: [...INITIAL_STAFF],
  cart: [],
  selectedCustomerId: "c1",
  discountPercent: 0,
  paymentMethod: "cash",

  setPaymentMethod: (m) => set({ paymentMethod: m }),
  setSelectedCustomer: (id) => set({ selectedCustomerId: id }),
  setDiscount: (d) => set({ discountPercent: Math.min(100, Math.max(0, d)) }),

  addToCart: (product) => {
    const { cart } = get()
    const existing = cart.find((c) => c.product.id === product.id)
    if (existing) {
      set({ cart: cart.map((c) => c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c) })
    } else {
      set({ cart: [...cart, { product, quantity: 1 }] })
    }
  },

  removeFromCart: (productId) => {
    set({ cart: get().cart.filter((c) => c.product.id !== productId) })
  },

  updateCartQty: (productId, qty) => {
    if (qty <= 0) {
      set({ cart: get().cart.filter((c) => c.product.id !== productId) })
    } else {
      set({ cart: get().cart.map((c) => c.product.id === productId ? { ...c, quantity: qty } : c) })
    }
  },

  clearCart: () => set({ cart: [], discountPercent: 0, selectedCustomerId: "c1", paymentMethod: "cash" }),

  completeSale: () => {
    const { cart, customers, selectedCustomerId, discountPercent, paymentMethod, sales, products } = get()
    if (cart.length === 0) return null

    const subtotal = cart.reduce((s, c) => s + c.product.price * c.quantity, 0)
    const discount = Math.round(subtotal * discountPercent / 100)
    const total = subtotal - discount
    const customer = customers.find((c) => c.id === selectedCustomerId)
    const invoiceNum = 1029 + sales.length
    const paymentLabel = paymentMethod === "mpesa" ? "M-Pesa" : paymentMethod === "card" ? "Card" : "Cash"

    const newSale: DemoSale = {
      id: `s${sales.length + 1}`,
      invoice: `DEMO-${invoiceNum}`,
      customer: customer?.name ?? "Walk-in Customer",
      items: cart.map((c) => ({ name: c.product.name, qty: c.quantity, price: c.product.price, total: c.product.price * c.quantity })),
      subtotal,
      discount,
      total,
      payment: paymentLabel,
      status: "Completed",
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    }

    const updatedProducts = products.map((p) => {
      const cartItem = cart.find((c) => c.product.id === p.id)
      if (cartItem) {
        const newStock = p.stock - cartItem.quantity
        return { ...p, stock: newStock, status: calcStatus(newStock, p.minStock) }
      }
      return p
    })

    set({
      sales: [newSale, ...sales],
      products: updatedProducts,
      cart: [],
      discountPercent: 0,
      selectedCustomerId: "c1",
      paymentMethod: "cash",
    })

    return newSale
  },

  addExpense: (e) => {
    set({ expenses: [...get().expenses, { ...e, id: `e${get().expenses.length + 1}` }] })
  },

  addCustomer: (c) => {
    set({ customers: [...get().customers, { ...c, id: `c${get().customers.length + 1}`, orders: 0, totalSpent: 0, lastPurchase: "\u2014" }] })
  },

  addProduct: (p) => {
    const id = `p${get().products.length + 1}`
    set({ products: [...get().products, { ...p, id, status: calcStatus(p.stock, p.minStock), color: "#6366f1", emoji: "\uD83D\uDCE6" }] })
  },

  resetDemo: () => {
    set({
      products: [...INITIAL_PRODUCTS],
      customers: [...INITIAL_CUSTOMERS],
      sales: makeInitialSales(),
      expenses: [...INITIAL_EXPENSES],
      staff: [...INITIAL_STAFF],
      cart: [],
      selectedCustomerId: "c1",
      discountPercent: 0,
      paymentMethod: "cash",
    })
  },
}))
