"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { Sidebar } from "./sidebar"
import { Header } from "./header"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useAuth } from "@/hooks/use-auth"

interface DashboardLayoutProps {
  children: React.ReactNode
  title?: string
}

const OWNER_ONLY_ROUTES = ["/users", "/roles", "/branches", "/settings"]

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const [collapsed, setCollapsed] = React.useState(false)
  const isMobile = useMediaQuery("(max-width: 768px)")
  const { user, isLoading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

  React.useEffect(() => {
    if (isMobile) {
      setCollapsed(true)
    }
  }, [isMobile])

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
    <div className="min-h-screen">
      <Sidebar isCollapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      <div
        className="transition-all duration-300"
        style={{
          marginLeft: isMobile ? 0 : collapsed ? "4rem" : "16rem",
        }}
      >
        <Header
          onMenuClick={() => setCollapsed(!collapsed)}
          title={title}
        />
        <main className="p-4 md:p-6">{children}</main>
      </div>
    </div>
  )
}
