import * as React from "react"
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Warehouse,
  Users,
  Truck,
  Receipt,
  ShoppingBag,
  CreditCard,
  BarChart3,
  Building2,
  UserCog,
  Shield,
  Settings,
} from "lucide-react"

export interface NavItem {
  label: string
  href: string
  icon: string
  exact?: boolean
}

export const iconMap: Record<string, React.ElementType> = {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Warehouse,
  Users,
  Truck,
  Receipt,
  ShoppingBag,
  CreditCard,
  BarChart3,
  Building2,
  UserCog,
  Shield,
  Settings,
}

// Navigation structure divided into operational and administrative groups
export const OPERATIONAL_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard", exact: true },
  { label: "POS", href: "/pos", icon: "ShoppingCart", exact: false },
  { label: "Products", href: "/products", icon: "Package", exact: false },
  { label: "Inventory", href: "/inventory", icon: "Warehouse", exact: false },
  { label: "Customers", href: "/customers", icon: "Users", exact: false },
  { label: "Suppliers", href: "/suppliers", icon: "Truck", exact: false },
  { label: "Sales", href: "/sales", icon: "Receipt", exact: false },
  { label: "Purchases", href: "/purchases", icon: "ShoppingBag", exact: false },
  { label: "Expenses", href: "/expenses", icon: "CreditCard", exact: false },
  { label: "Reports", href: "/reports", icon: "BarChart3", exact: false },
]

export const ADMIN_ITEMS: NavItem[] = [
  { label: "Branches", href: "/branches", icon: "Building2", exact: false },
  { label: "Users", href: "/users", icon: "UserCog", exact: false },
  { label: "Roles", href: "/roles", icon: "Shield", exact: false },
  { label: "Settings", href: "/settings", icon: "Settings", exact: false },
]

export function canAccessRoute(role: string | undefined | null, href: string): boolean {
  if (!role) return false
  if (role === "cashier") {
    return ["/pos", "/sales"].includes(href)
  }
  if (["/branches", "/users", "/roles", "/settings"].includes(href)) {
    return ["owner", "admin"].includes(role)
  }
  if (["/reports"].includes(href)) {
    return ["owner", "admin", "manager"].includes(role)
  }
  return true
}

export function isRouteActive(currentPath: string, href: string, exact?: boolean): boolean {
  if (exact) return currentPath === href
  return currentPath === href || currentPath.startsWith(`${href}/`)
}
