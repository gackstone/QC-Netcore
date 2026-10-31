"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"
import { useOfflineStore } from "@/stores/offline-store"
import { getInitials } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Menu, Wifi, WifiOff, Bell, LogOut, User as UserIcon, Store } from "lucide-react"
import { ThemeToggle, ThemeSegmented } from "@/components/theme/theme-toggle"

interface HeaderProps {
  onMenuClick: () => void
  title?: string
}

export function Header({ onMenuClick, title }: HeaderProps) {
  const { user, company, branch, signOut } = useAuth()
  const isOnline = useOfflineStore((s) => s.isOnline)
  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false)
  const menuRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 sm:gap-4 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-3 sm:px-4 md:px-6">
      <Button
        id="header-menu-button"
        variant="ghost"
        size="icon"
        className="lg:hidden h-11 w-11 shrink-0"
        onClick={onMenuClick}
        aria-label="Toggle navigation menu"
      >
        <Menu className="h-5 w-5" />
      </Button>

      <div className="flex-1 min-w-0">
        {title && (
          <h1 className="text-lg font-semibold truncate">{title}</h1>
        )}
        {!title && company && (
          <div className="flex items-center gap-2 truncate">
            <span className="text-sm font-medium truncate">{company.name}</span>
            {branch && (
              <span className="text-xs text-muted-foreground truncate">/ {branch.name}</span>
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
        <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl">
          <Bell className="h-4 w-4" />
        </Button>
        <ThemeToggle />

        {/* User Profile Menu with Logout Button */}
        {user && (() => {
          const displayName = user.full_name || user.email || "User"
          const nameParts = displayName.split(" ")
          const firstName = nameParts[0] || "U"
          const lastName = nameParts.slice(1).join(" ") || ""

          return (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-label="Open profile menu"
                aria-expanded={profileMenuOpen}
                className="flex h-11 items-center gap-2 rounded-xl px-1.5 sm:px-2 hover:bg-accent transition-colors cursor-pointer shrink-0"
              >
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs bg-primary text-primary-foreground font-semibold">
                    {getInitials(firstName, lastName)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden md:inline text-xs font-medium max-w-[120px] truncate">
                  {displayName}
                </span>
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl z-50 animate-in fade-in-0 zoom-in-95"
                >
                  <div className="px-3 py-2 border-b mb-1">
                    <p className="text-sm font-semibold truncate">{displayName}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 font-semibold capitalize text-secondary-foreground">
                        <UserIcon className="h-3 w-3" />
                        {user.role}
                      </span>
                      {company && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <Store className="h-3 w-3 shrink-0" />
                          <span className="truncate">{company.name}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="px-2 py-1.5 border-b mb-1">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                      Appearance
                    </p>
                    <ThemeSegmented className="w-full justify-between" />
                  </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileMenuOpen(false)
                    signOut()
                  }}
                  className="flex w-full min-h-[40px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        )
      })()}
      </div>
    </header>
  )
}
