"use client"

import * as React from "react"
import { Sidebar } from "./sidebar"
import { Header } from "./header"
import { useMediaQuery } from "@/hooks/use-media-query"

interface DashboardLayoutProps {
  children: React.ReactNode
  title?: string
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const [collapsed, setCollapsed] = React.useState(false)
  const isMobile = useMediaQuery("(max-width: 768px)")

  React.useEffect(() => {
    if (isMobile) {
      setCollapsed(true)
    }
  }, [isMobile])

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
