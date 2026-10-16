export const APP_NAME = "Quantum POS"
export const APP_DESCRIPTION = "Modern offline-first cloud POS for Kenya"

export const CURRENCY = "KES"
export const TAX_RATE = 16 // Kenya VAT rate

export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "mpesa", label: "M-Pesa" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "credit", label: "Credit" },
] as const

export const SALE_STATUSES = [
  { value: "pending", label: "Pending", color: "text-yellow-600" },
  { value: "completed", label: "Completed", color: "text-green-600" },
  { value: "cancelled", label: "Cancelled", color: "text-red-600" },
  { value: "refunded", label: "Refunded", color: "text-blue-600" },
] as const

export const PURCHASE_STATUSES = [
  { value: "draft", label: "Draft", color: "text-gray-600" },
  { value: "ordered", label: "Ordered", color: "text-yellow-600" },
  { value: "received", label: "Received", color: "text-green-600" },
  { value: "cancelled", label: "Cancelled", color: "text-red-600" },
] as const

export const USER_ROLES = [
  { value: "owner", label: "Owner" },
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "cashier", label: "Cashier" },
  { value: "viewer", label: "Viewer" },
] as const

export const PRODUCT_UNITS = [
  "piece",
  "kg",
  "g",
  "lb",
  "oz",
  "litre",
  "ml",
  "box",
  "pack",
  "dozen",
  "pair",
  "set",
] as const

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Utilities",
  "Salaries",
  "Supplies",
  "Transport",
  "Marketing",
  "Maintenance",
  "Insurance",
  "Taxes",
  "Other",
] as const

export const STOCK_MOVEMENT_TYPES = [
  { value: "purchase", label: "Purchase", color: "text-green-600" },
  { value: "sale", label: "Sale", color: "text-red-600" },
  { value: "adjustment", label: "Adjustment", color: "text-yellow-600" },
  { value: "return", label: "Return", color: "text-blue-600" },
  { value: "transfer", label: "Transfer", color: "text-purple-600" },
  { value: "damage", label: "Damage", color: "text-orange-600" },
] as const

export const ITEMS_PER_PAGE = 25

export const POS_SHORTCUTS = {
  SEARCH: "Ctrl+K",
  PAY: "F2",
  HOLD: "F3",
  CLEAR: "F4",
  DISCOUNT: "F5",
  CUSTOMER: "F6",
  CASH_PAYMENT: "F7",
  MPESA_PAYMENT: "F8",
} as const

export const NAVIGATION_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
  { label: "POS", href: "/pos", icon: "ShoppingCart" },
  { label: "Products", href: "/products", icon: "Package" },
  { label: "Inventory", href: "/inventory", icon: "Warehouse" },
  { label: "Customers", href: "/customers", icon: "Users" },
  { label: "Suppliers", href: "/suppliers", icon: "Truck" },
  { label: "Sales", href: "/sales", icon: "Receipt" },
  { label: "Purchases", href: "/purchases", icon: "ShoppingBag" },
  { label: "Expenses", href: "/expenses", icon: "CreditCard" },
  { label: "Reports", href: "/reports", icon: "BarChart3" },
  { label: "Branches", href: "/branches", icon: "Building2" },
  { label: "Users", href: "/users", icon: "UserCog" },
  { label: "Roles", href: "/roles", icon: "Shield" },
  { label: "Settings", href: "/settings", icon: "Settings" },
] as const
