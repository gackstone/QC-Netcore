"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useDemoStore } from "@/stores/demo-store"
import {
  LayoutDashboard, ShoppingCart, Package, Warehouse, Users, Truck,
  Receipt, ShoppingBag, CreditCard, BarChart3, UserCog, Settings,
  ChevronLeft, Menu, LogOut, RotateCcw,
} from "lucide-react"
import { ThemeToggle } from "@/components/theme/theme-toggle"

const NAV_ITEMS = [
  { label: "Dashboard", href: "/demo", icon: LayoutDashboard },
  { label: "POS", href: "/demo/pos", icon: ShoppingCart },
  { label: "Products", href: "/demo/products", icon: Package },
  { label: "Inventory", href: "/demo/inventory", icon: Warehouse },
  { label: "Customers", href: "/demo/customers", icon: Users },
  { label: "Sales", href: "/demo/sales", icon: Receipt },
  { label: "Expenses", href: "/demo/expenses", icon: CreditCard },
  { label: "Reports", href: "/demo/reports", icon: BarChart3 },
  { label: "Staff", href: "/demo/staff", icon: UserCog },
  { label: "Settings", href: "/demo/settings", icon: Settings },
]

interface DemoLayoutProps {
  children: React.ReactNode
}

export default function DemoLayout({ children }: DemoLayoutProps) {
  const [collapsed, setCollapsed] = React.useState(false)
  const [showReset, setShowReset] = React.useState(false)
  const isMobile = useMediaQuery("(max-width: 768px)")
  const pathname = usePathname()
  const resetDemo = useDemoStore((s) => s.resetDemo)

  React.useEffect(() => {
    if (isMobile) setCollapsed(true)
  }, [isMobile])

  return (
    <div className="min-h-screen bg-background">
      {isMobile && !collapsed && (
        <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setCollapsed(true)} />
      )}

      <aside className={cn(
        "fixed left-0 top-0 z-50 flex h-full flex-col border-r bg-sidebar text-sidebar-foreground transition-all duration-300",
        collapsed ? "w-16" : "w-64",
        isMobile && "w-64",
        isMobile && collapsed && "-translate-x-full"
      )}>
        <div className="flex h-14 items-center justify-between px-4">
          {!collapsed && (
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight">Quantum POS</span>
              <Badge className="text-[10px] px-1.5 py-0 bg-secondary text-secondary-foreground">DEMO</Badge>
            </div>
          )}
          <Button variant="ghost" size="icon" onClick={() => setCollapsed(!collapsed)} className="h-11 w-11">
            {collapsed ? <Menu className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>
        <Separator />
        <ScrollArea className="flex-1 py-2">
          <nav className="space-y-1 px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href || (item.href !== "/demo" && pathname.startsWith(item.href))
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    collapsed && "justify-center px-2"
                  )}
                  title={collapsed ? item.label : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
              )
            })}
          </nav>
        </ScrollArea>
        <Separator />
        <div className="p-2 space-y-1">
          <Button
            variant="ghost"
            className={cn("w-full justify-start gap-3 text-sm", collapsed && "justify-center px-2")}
            onClick={() => setShowReset(true)}
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Reset Demo</span>}
          </Button>
          <Link href="/landing.html">
            <Button
              variant="ghost"
              className={cn("w-full justify-start gap-3 text-sm text-muted-foreground", collapsed && "justify-center px-2")}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Exit Demo</span>}
            </Button>
          </Link>
        </div>
        <Separator />
        <div className="p-3">
          {!collapsed ? (
            <div className="flex items-center gap-3 rounded-lg px-3 py-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">DC</div>
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-medium truncate">Demo Cashier</p>
                <p className="text-xs text-muted-foreground truncate">Quantum Electronics</p>
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">DC</div>
            </div>
          )}
        </div>
      </aside>

      <div className={cn("transition-all duration-300", isMobile ? "ml-0" : collapsed ? "ml-16" : "ml-64")}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background/95 backdrop-blur px-4 md:px-6">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setCollapsed(false)}>
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex-1 flex items-center gap-2">
            <span className="text-sm font-medium">Quantum Electronics</span>
            <span className="text-xs text-muted-foreground">/ Main Branch</span>
          </div>
          <ThemeToggle />
          <Badge className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800">
            DEMO MODE
          </Badge>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </div>

      {showReset && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50">
          <div className="bg-card border rounded-xl p-6 w-full max-w-sm shadow-lg">
            <h3 className="text-lg font-semibold mb-2">Reset Demo Data?</h3>
            <p className="text-sm text-muted-foreground mb-4">This will reset all products, customers, sales, and expenses to their original demo state.</p>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowReset(false)}>Cancel</Button>
              <Button variant="destructive" onClick={() => { resetDemo(); setShowReset(false) }}>Reset</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
