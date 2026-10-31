"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { Sidebar } from "./sidebar"
import { MobileDrawer } from "./mobile-drawer"
import { Header } from "./header"
import { useAuth } from "@/hooks/use-auth"
import { useSidebarStore } from "@/stores/sidebar-store"

interface DashboardLayoutProps {
  children: React.ReactNode
  title?: string
}

const OWNER_ONLY_ROUTES = ["/users", "/roles", "/branches", "/settings"]

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const toggleMobileOpen = useSidebarStore((s) => s.toggleMobileOpen)
  const { user, isLoading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

  React.useEffect(() => {
    if (isLoading) return

    if (!user) {
      const nextQuery = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : ""
      router.replace(`/login${nextQuery}`)
      return
    }

    if (user.must_change_password) {
      router.replace("/reset-password?first_login=1")
      return
    }

    const role = user.role || "cashier"
    if (role === "cashier") {
      const allowed = pathname.startsWith("/pos") || pathname.startsWith("/sales")
      if (!allowed) {
        router.replace("/pos")
      }
    } else if (role === "manager") {
      const isOwnerRoute = OWNER_ONLY_ROUTES.some(
        (r) => pathname === r || pathname.startsWith(`${r}/`)
      )
      if (isOwnerRoute) {
        router.replace("/dashboard")
      }
    }
  }, [user, isLoading, pathname, router])

  return (
    <div className="min-h-screen flex w-full bg-background text-foreground">
      <Sidebar />
      <MobileDrawer />
      <div className="flex-1 min-w-0 flex flex-col">
        <Header
          onMenuClick={toggleMobileOpen}
          title={title}
        />
        <main className="p-4 md:p-6 flex-1 min-w-0">{children}</main>
      </div>
    </div>
  )
}
