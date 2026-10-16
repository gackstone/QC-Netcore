"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { useAuth } from "@/hooks/use-auth"
import { useMediaQuery } from "@/hooks/use-media-query"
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
  ChevronLeft,
  LogOut,
  Menu,
  X,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { getInitials } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { NAVIGATION_ITEMS } from "@/lib/constants"

const iconMap: Record<string, React.ElementType> = {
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

interface SidebarProps {
  isCollapsed: boolean
  onToggle: () => void
}

export function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  const pathname = usePathname()
  const { user, signOut } = useAuth()
  const isMobile = useMediaQuery("(max-width: 768px)")

  const filteredItems = NAVIGATION_ITEMS.filter((item) => {
    if (!user) return false
    if (user.role === "cashier") {
      return ["/pos", "/sales"].includes(item.href)
    }
    if (["/branches", "/users", "/roles", "/settings"].includes(item.href)) {
      return ["owner", "admin"].includes(user.role)
    }
    if (["/reports"].includes(item.href)) {
      return ["owner", "admin", "manager"].includes(user.role)
    }
    return true
  })

  return (
    <>
      {isMobile && !isCollapsed && (
        <div className="fixed inset-0 z-40 bg-black/50" onClick={onToggle} />
      )}
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-full flex-col border-r bg-sidebar text-sidebar-foreground transition-all duration-300",
          isCollapsed ? "w-16" : "w-64",
          isMobile && "w-64",
          isMobile && isCollapsed && "-translate-x-full"
        )}
      >
        <div className="flex h-14 items-center justify-between px-4">
          {!isCollapsed && (
            <span className="text-lg font-bold tracking-tight">Quantum POS</span>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            className="h-11 w-11"
          >
            {isCollapsed ? <Menu className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>

        <Separator />

        <ScrollArea className="flex-1 py-2">
          <nav className="space-y-1 px-2">
            {filteredItems.map((item) => {
              const Icon = iconMap[item.icon]
              const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href))
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    isCollapsed && "justify-center px-2"
                  )}
                  title={isCollapsed ? item.label : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span>{item.label}</span>}
                </Link>
              )
            })}
          </nav>
        </ScrollArea>

        <Separator />

        <div className="p-2">
          {!isCollapsed ? (
            <div className="flex items-center gap-3 rounded-lg px-3 py-2">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="text-xs">
                  {user ? getInitials(user.full_name.split(' ')[0], user.full_name.split(' ').slice(1).join(' ')) : "?"}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-medium truncate">
                  {user ? user.full_name : ""}
                </p>
                <p className="text-xs text-muted-foreground truncate">{user?.role}</p>
              </div>
              <Button variant="ghost" size="icon" className="h-11 w-11" onClick={signOut}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button variant="ghost" size="icon" className="w-full h-11" onClick={signOut}>
              <LogOut className="h-4 w-4" />
            </Button>
          )}
        </div>
      </aside>
    </>
  )
}
