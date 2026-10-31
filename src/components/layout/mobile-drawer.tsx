"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { X, LogOut } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/hooks/use-auth"
import { useSidebarStore } from "@/stores/sidebar-store"
import {
  OPERATIONAL_ITEMS,
  ADMIN_ITEMS,
  iconMap,
  canAccessRoute,
  isRouteActive,
} from "@/config/navigation"
import { LiveClock } from "./live-clock"

export function MobileDrawer() {
  const pathname = usePathname()
  const { user, company, branch, signOut } = useAuth()
  const { isMobileOpen, setMobileOpen } = useSidebarStore()
  const drawerRef = React.useRef<HTMLDivElement>(null)
  const closeButtonRef = React.useRef<HTMLButtonElement>(null)
  const [isSigningOut, setIsSigningOut] = React.useState(false)

  // Close drawer on route change
  React.useEffect(() => {
    if (isMobileOpen) {
      setMobileOpen(false)
    }
  }, [pathname, setMobileOpen])

  // Close drawer on Escape key
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isMobileOpen) {
        setMobileOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isMobileOpen, setMobileOpen])

  // Lock body scroll when drawer is open
  React.useEffect(() => {
    if (isMobileOpen) {
      const originalOverflow = document.body.style.overflow
      document.body.style.overflow = "hidden"
      return () => {
        document.body.style.overflow = originalOverflow
      }
    }
  }, [isMobileOpen])

  // Focus trap inside drawer and focus restoration to hamburger on close
  React.useEffect(() => {
    if (!isMobileOpen) return

    // Focus close button initially
    const timer = setTimeout(() => {
      closeButtonRef.current?.focus()
    }, 50)

    function handleTabKey(e: KeyboardEvent) {
      if (e.key !== "Tab" || !drawerRef.current) return
      const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
      )
      if (focusables.length === 0) return

      const first = focusables[0]
      const last = focusables[focusables.length - 1]

      if (e.shiftKey) {
        if (document.activeElement === first) {
          last.focus()
          e.preventDefault()
        }
      } else {
        if (document.activeElement === last) {
          first.focus()
          e.preventDefault()
        }
      }
    }

    window.addEventListener("keydown", handleTabKey)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("keydown", handleTabKey)
      // Return focus to hamburger trigger
      document.getElementById("header-menu-button")?.focus()
    }
  }, [isMobileOpen])

  if (!isMobileOpen) {
    return null
  }

  const role = user?.role
  const visiblePrimary = OPERATIONAL_ITEMS.filter((item) => canAccessRoute(role, item.href))
  const visibleSecondary = ADMIN_ITEMS.filter((item) => canAccessRoute(role, item.href))

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 lg:hidden overflow-hidden"
    >
      {/* Dimmed & slightly blurred backdrop */}
      <div
        role="presentation"
        onClick={() => setMobileOpen(false)}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity duration-200 animate-in fade-in motion-reduce:transition-none"
      />

      {/* Floating Drawer Panel (Arcade Fx pattern with QC POS branding) */}
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        className={cn(
          "fixed top-3 bottom-3 left-3",
          "top-[calc(12px+env(safe-area-inset-top))] bottom-[calc(12px+env(safe-area-inset-bottom))] left-[calc(12px+env(safe-area-inset-left))]",
          "z-50 flex flex-col",
          "w-[62vw] min-w-[260px] max-w-[340px]",
          "h-[calc(100dvh-24px)]",
          "rounded-[28px] border border-border/60",
          "bg-card/95 backdrop-blur-md text-card-foreground shadow-2xl shadow-black/40",
          "animate-in slide-in-from-left duration-200 ease-out motion-reduce:animate-none",
          "overflow-hidden select-none"
        )}
      >
        {/* 1. Header Row: Live Clock, Date, Subtitle, Close X button */}
        <div className="shrink-0 px-4.5 pt-4 pb-3 border-b border-border/50 bg-muted/20">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <LiveClock />
              {company && (
                <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-muted-foreground/80 truncate">
                  <span className="truncate">{company.name}</span>
                  {branch && <span className="shrink-0 truncate">/ {branch.name}</span>}
                </div>
              )}
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="h-9 w-9 rounded-full border border-border/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 2. Scrollable Navigation List */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4 overscroll-contain">
          {/* Primary Navigation */}
          <nav className="space-y-1" aria-label="Primary navigation">
            {visiblePrimary.map((item) => {
              const Icon = iconMap[item.icon]
              const active = isRouteActive(pathname, item.href, item.exact)

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "group relative flex h-12 items-center rounded-xl px-3 gap-3 text-[15px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-primary/10 text-foreground font-bold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  )}
                >
                  {/* Active Indicator Bar on Left Edge */}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-1.5 top-1/2 -translate-y-1/2 h-5 w-1 rounded-full bg-primary"
                    />
                  )}

                  <div className="flex h-5 w-5 shrink-0 items-center justify-center ml-1">
                    <Icon
                      className={cn(
                        "h-5 w-5 transition-transform group-hover:scale-105",
                        active ? "text-primary stroke-[2.2]" : "text-muted-foreground group-hover:text-foreground stroke-[1.8]"
                      )}
                    />
                  </div>

                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </nav>

          {/* Divider between Primary and Secondary groups */}
          {visibleSecondary.length > 0 && (
            <div className="pt-2 border-t border-border/40">
              <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">
                Management
              </p>
              <nav className="space-y-1" aria-label="Administrative navigation">
                {visibleSecondary.map((item) => {
                  const Icon = iconMap[item.icon]
                  const active = isRouteActive(pathname, item.href, item.exact)

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "group relative flex h-12 items-center rounded-xl px-3 gap-3 text-[15px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "bg-primary/10 text-foreground font-bold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      )}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-1.5 top-1/2 -translate-y-1/2 h-5 w-1 rounded-full bg-primary"
                        />
                      )}

                      <div className="flex h-5 w-5 shrink-0 items-center justify-center ml-1">
                        <Icon
                          className={cn(
                            "h-5 w-5 transition-transform group-hover:scale-105",
                            active ? "text-primary stroke-[2.2]" : "text-muted-foreground group-hover:text-foreground stroke-[1.8]"
                          )}
                        />
                      </div>

                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </nav>
            </div>
          )}
        </div>

        {/* 3. Pinned Bottom Sign Out Button (Image 2 Target Match) */}
        <div className="shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] border-t border-border/50 bg-muted/20">
          <button
            type="button"
            aria-label="Sign Out"
            disabled={isSigningOut}
            onClick={async () => {
              if (isSigningOut) return
              setIsSigningOut(true)
              try {
                setMobileOpen(false)
                await signOut()
              } catch {
                setIsSigningOut(false)
              }
            }}
            className={cn(
              "mobile-signout-btn w-full flex h-11 min-h-[44px] items-center justify-center px-4 rounded-xl",
              "font-bold text-[17px] leading-normal tracking-tight shadow-sm select-none",
              "transition-colors duration-150 motion-reduce:transition-none cursor-pointer",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--signout-ring)] focus-visible:ring-offset-2",
              "disabled:opacity-75 disabled:pointer-events-none"
            )}
          >
            <span>{isSigningOut ? "Signing out..." : "Sign Out"}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
