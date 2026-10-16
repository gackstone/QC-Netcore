"use client"

import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"
import { useOfflineStore } from "@/stores/offline-store"
import { Menu, Wifi, WifiOff, Bell } from "lucide-react"

interface HeaderProps {
  onMenuClick: () => void
  title?: string
}

export function Header({ onMenuClick, title }: HeaderProps) {
  const { company, branch } = useAuth()
  const isOnline = useOfflineStore((s) => s.isOnline)

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 md:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onMenuClick}
      >
        <Menu className="h-5 w-5" />
      </Button>

      <div className="flex-1">
        {title && (
          <h1 className="text-lg font-semibold">{title}</h1>
        )}
        {!title && company && (
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{company.name}</span>
            {branch && (
              <span className="text-xs text-muted-foreground">/ {branch.name}</span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          {isOnline ? (
            <Wifi className="h-4 w-4 text-green-500" />
          ) : (
            <WifiOff className="h-4 w-4 text-red-500" />
          )}
          <span className="text-xs text-muted-foreground hidden sm:inline">
            {isOnline ? "Online" : "Offline"}
          </span>
        </div>
        <Button variant="ghost" size="icon" className="h-11 w-11">
          <Bell className="h-4 w-4" />
        </Button>
      </div>
    </header>
  )
}
