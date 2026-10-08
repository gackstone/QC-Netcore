import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { CartItem, Product, Customer } from "@/types"

interface CartStore {
  items: CartItem[]
  customer: Customer | null
  paymentMethod: "cash" | "mpesa" | "card" | "bank_transfer" | "credit"
  discount: number
  searchQuery: string
  selectedCategory: string | null

  addItem: (product: Product, quantity?: number) => void
  removeItem: (productId: string) => void
  updateQuantity: (productId: string, quantity: number) => void
  updateDiscount: (productId: string, discount: number) => void
  clearCart: () => void
  setCustomer: (customer: Customer | null) => void
  setPaymentMethod: (method: "cash" | "mpesa" | "card" | "bank_transfer" | "credit") => void
  setDiscount: (discount: number) => void
  setSearchQuery: (query: string) => void
  setSelectedCategory: (categoryId: string | null) => void

  getSubtotal: () => number
  getTaxAmount: (taxRate?: number) => number
  getTotal: (taxRate?: number) => number
  getItemCount: () => number
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      customer: null,
      paymentMethod: "cash",
      discount: 0,
      searchQuery: "",
      selectedCategory: null,

      addItem: (product, quantity = 1) => {
        const { items } = get()
        const existing = items.find((item) => item.product.id === product.id)

        if (existing) {
          set({
            items: items.map((item) =>
              item.product.id === product.id
                ? {
                    ...item,
                    quantity: item.quantity + quantity,
                    total: (item.quantity + quantity) * item.product.unit_price - item.discount,
                  }
                : item
            ),
          })
        } else {
          const newItem: CartItem = {
            product,
            quantity,
            discount: 0,
            total: quantity * product.unit_price,
          }
          set({ items: [...items, newItem] })
        }
      },

      removeItem: (productId) => {
        set({ items: get().items.filter((item) => item.product.id !== productId) })
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId)
          return
        }
        set({
          items: get().items.map((item) =>
            item.product.id === productId
              ? {
                  ...item,
                  quantity,
                  total: quantity * item.product.unit_price - item.discount,
                }
              : item
          ),
        })
      },

      updateDiscount: (productId, discount) => {
        set({
          items: get().items.map((item) =>
            item.product.id === productId
              ? {
                  ...item,
                  discount,
                  total: item.quantity * item.product.unit_price - discount,
                }
              : item
          ),
        })
      },

      clearCart: () => {
        set({ items: [], customer: null, discount: 0 })
      },

      setCustomer: (customer) => set({ customer }),
      setPaymentMethod: (method) => set({ paymentMethod: method }),
      setDiscount: (discount) => set({ discount }),
      setSearchQuery: (query) => set({ searchQuery: query }),
      setSelectedCategory: (categoryId) => set({ selectedCategory: categoryId }),

      getSubtotal: () => {
        return get().items.reduce((sum, item) => sum + item.total, 0)
      },

      getTaxAmount: (taxRate = 16) => {
        const subtotal = get().getSubtotal()
        return Math.round(subtotal * (taxRate / 100) * 100) / 100
      },

      getTotal: (taxRate = 16) => {
        const subtotal = get().getSubtotal()
        const tax = get().getTaxAmount(taxRate)
        return Math.round((subtotal + tax - get().discount) * 100) / 100
      },

      getItemCount: () => {
        return get().items.reduce((sum, item) => sum + item.quantity, 0)
      },
    }),
    {
      name: "quantum-pos-cart",
      partialize: (state) => ({
        items: state.items,
        customer: state.customer,
        paymentMethod: state.paymentMethod,
        discount: state.discount,
      }),
    }
  )
)
