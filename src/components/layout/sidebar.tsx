"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn, getInitials } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useAuth } from "@/hooks/use-auth"
import { useSidebarStore, getSavedSidebarMode } from "@/stores/sidebar-store"
import type { SidebarMode } from "@/types/sidebar"
import {
  OPERATIONAL_ITEMS,
  ADMIN_ITEMS,
  iconMap,
  canAccessRoute,
  isRouteActive,
} from "@/config/navigation"
import {
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  MousePointer,
  Check,
} from "lucide-react"

export function Sidebar() {
  const pathname = usePathname()
  const { user, signOut } = useAuth()
  const asideRef = React.useRef<HTMLElement>(null)

  const {
    mode,
    isHovered,
    isMenuOpen,
    setMode,
    setHovered,
  } = useSidebarStore()

  const [modeMenuOpen, setModeMenuOpen] = React.useState(false)
  const [isFocusWithin, setIsFocusWithin] = React.useState(false)
  const hoverTimerRef = React.useRef<NodeJS.Timeout | null>(null)
  const leaveTimerRef = React.useRef<NodeJS.Timeout | null>(null)
  const modeMenuRef = React.useRef<HTMLDivElement>(null)

  // Hydrate saved desktop sidebar mode after mount to prevent SSR/client hydration mismatch (React #418)
  React.useEffect(() => {
    const savedMode = getSavedSidebarMode()
    if (savedMode !== mode) {
      setMode(savedMode)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Close mode menu on outside click
  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false)
      }
    }
    if (modeMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside)
      return () => document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [modeMenuOpen])

  // Desktop hover intent timers: 100ms enter delay, 150ms leave delay
  const handlePointerEnter = React.useCallback(() => {
    if (mode !== "hover") return
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current)
      leaveTimerRef.current = null
    }
    if (!hoverTimerRef.current) {
      hoverTimerRef.current = setTimeout(() => {
        setHovered(true)
        hoverTimerRef.current = null
      }, 100)
    }
  }, [mode, setHovered])

  const handlePointerLeave = React.useCallback(() => {
    if (mode !== "hover") return
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
    if (!leaveTimerRef.current) {
      leaveTimerRef.current = setTimeout(() => {
        if (!isMenuOpen) {
          setHovered(false)
        }
        leaveTimerRef.current = null
      }, 150)
    }
  }, [mode, isMenuOpen, setHovered])

  // Desktop focus-within handlers for keyboard accessibility
  const handleFocus = () => {
    if (mode === "hover") {
      setIsFocusWithin(true)
      setHovered(true)
    }
  }

  const handleBlur = (e: React.FocusEvent) => {
    if (mode === "hover") {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
        setIsFocusWithin(false)
        if (!isMenuOpen) {
          setHovered(false)
        }
      }
    }
  }

  // Calculate visual expanded state for desktop
  const isDesktopExpanded =
    mode === "expanded"
      ? true
      : mode === "collapsed"
        ? false
        : isHovered || isFocusWithin || isMenuOpen

  const role = user?.role
  const visibleOperational = OPERATIONAL_ITEMS.filter((i) => canAccessRoute(role, i.href))
  const visibleAdmin = ADMIN_ITEMS.filter((i) => canAccessRoute(role, i.href))

  const renderNavItem = (item: { label: string; href: string; icon: string; exact?: boolean }) => {
    const Icon = iconMap[item.icon]
    const active = isRouteActive(pathname, item.href, item.exact)

    const linkContent = (
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-10 items-center rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring cursor-pointer select-none",
          active
            ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
        )}
      >
        {/* Fixed 3.5rem Icon Column to prevent any horizontal jumping */}
        <div className="flex h-10 w-14 shrink-0 items-center justify-center">
          <Icon
            className={cn(
              "h-4 w-4 transition-transform duration-150 group-hover:scale-105",
              active ? "text-primary" : "text-sidebar-foreground/70 group-hover:text-sidebar-foreground"
            )}
          />
        </div>

        {/* Animated Label */}
        <span
          className={cn(
            "overflow-hidden whitespace-nowrap text-xs tracking-tight transition-all duration-200 ease-out",
            isDesktopExpanded
              ? "max-w-[160px] opacity-100 translate-x-0"
              : "max-w-0 opacity-0 -translate-x-1.5 pointer-events-none"
          )}
        >
          {item.label}
        </span>
      </Link>
    )

    // In rail/collapsed mode on desktop, wrap in Radix Tooltip
    if (mode === "collapsed" && !isHovered) {
      return (
        <Tooltip key={item.href} delayDuration={0}>
          <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={12} className="font-medium text-xs">
            {item.label}
          </TooltipContent>
        </Tooltip>
      )
    }

    return <React.Fragment key={item.href}>{linkContent}</React.Fragment>
  }

  return (
    <TooltipProvider delayDuration={0}>
      {/* 1. Desktop Layout Placeholder Wrapper (>= 1024px) - FROZEN */}
      <div
        aria-hidden="true"
        className={cn(
          "hidden lg:block shrink-0 transition-[width] duration-200 ease-out",
          mode === "expanded" ? "w-56" : "w-14"
        )}
      />

      {/* 2. Desktop Navigation Sidebar (strictly hidden below 1024px) */}
      <aside
        id="main-sidebar"
        ref={asideRef}
        aria-label="Navigation menu"
        data-state={isDesktopExpanded ? "expanded" : "collapsed"}
        data-mode={mode}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(
          "hidden lg:flex fixed top-0 bottom-0 left-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
          "transition-all duration-200 ease-out z-40 translate-x-0",
          isDesktopExpanded ? "w-56 shadow-2xl shadow-black/25" : "w-14 shadow-none",
          mode === "hover" && isDesktopExpanded && "ring-1 ring-border/20"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-sidebar-border/60 px-0">
          <Link
            href="/dashboard"
            className="flex h-full flex-1 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring min-w-0"
          >
            {/* Fixed Icon Column for Logo */}
            <div className="flex h-14 w-14 shrink-0 items-center justify-center">
              <div className="flex h-8 w-8 items-center justify-center">
                <img
                  src="/logo.png"
                  alt="Quantum POS"
                  width={24}
                  height={24}
                  className="h-6 w-6 object-contain"
                />
              </div>
            </div>

            {/* Brand Title */}
            <div
              className={cn(
                "overflow-hidden whitespace-nowrap transition-all duration-200 ease-out",
                isDesktopExpanded ? "max-w-[150px] opacity-100 translate-x-0" : "max-w-0 opacity-0 -translate-x-1.5"
              )}
            >
              <span className="font-bold tracking-tight text-sm text-foreground">Quantum POS</span>
            </div>
          </Link>
        </div>

        {/* Scrollable Navigation List (hidden scrollbar, natural scroll) */}
        <nav
          aria-label="Main Navigation"
          className="flex-1 overflow-y-auto overflow-x-hidden py-2 space-y-4 scrollbar-none"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {/* Operational Group */}
          <div className="px-1.5 space-y-0.5">
            {isDesktopExpanded && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 animate-in fade-in duration-150">
                Operations
              </p>
            )}
            {visibleOperational.map(renderNavItem)}
          </div>

          {/* Section Divider & Admin Group */}
          {visibleAdmin.length > 0 && (
            <div className="px-1.5 space-y-0.5">
              <div className="my-2 border-t border-sidebar-border/60" />
              {isDesktopExpanded && (
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 animate-in fade-in duration-150">
                  Management
                </p>
              )}
              {visibleAdmin.map(renderNavItem)}
            </div>
          )}
        </nav>

        {/* Footer Area: Mode Switcher & User Profile */}
        <div className="border-t border-sidebar-border/60 bg-sidebar/50 p-1.5 space-y-1">
          {/* Sidebar Mode Switcher Control (Desktop only >= 1024px) */}
          <div className="relative" ref={modeMenuRef}>
            <button
              type="button"
              onClick={() => setModeMenuOpen((prev) => !prev)}
              aria-label={`Sidebar mode: ${mode}. Click to change.`}
              aria-expanded={modeMenuOpen}
              className={cn(
                "group relative flex h-10 w-full items-center rounded-lg text-xs font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring cursor-pointer"
              )}
            >
              <div className="flex h-10 w-14 shrink-0 items-center justify-center">
                {mode === "hover" ? (
                  <MousePointer className="h-4 w-4 text-primary" />
                ) : mode === "expanded" ? (
                  <PanelLeftClose className="h-4 w-4 text-primary" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4 text-primary" />
                )}
              </div>
              <span
                className={cn(
                  "overflow-hidden whitespace-nowrap transition-all duration-200 ease-out text-left",
                  isDesktopExpanded ? "max-w-[140px] opacity-100 translate-x-0" : "max-w-0 opacity-0 -translate-x-1.5"
                )}
              >
                {mode === "hover"
                  ? "Expand on hover"
                  : mode === "expanded"
                    ? "Always expanded"
                    : "Always collapsed"}
              </span>
            </button>

            {/* Mode selection popover */}
            {modeMenuOpen && (
              <div
                role="menu"
                className="absolute bottom-12 left-2 z-50 w-48 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-2xl animate-in fade-in-0 zoom-in-95"
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Sidebar Behavior
                </div>
                {[
                  {
                    value: "hover" as SidebarMode,
                    label: "Expand on hover",
                    desc: "Overlay on mouse hover",
                    icon: MousePointer,
                  },
                  {
                    value: "expanded" as SidebarMode,
                    label: "Always expanded",
                    desc: "Pinned open, pushes content",
                    icon: PanelLeftClose,
                  },
                  {
                    value: "collapsed" as SidebarMode,
                    label: "Always collapsed",
                    desc: "Slim icon rail with tooltips",
                    icon: PanelLeftOpen,
                  },
                ].map((opt) => {
                  const Icon = opt.icon
                  const active = mode === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMode(opt.value)
                        setModeMenuOpen(false)
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors cursor-pointer text-left",
                        active ? "bg-primary/10 text-primary font-semibold" : "hover:bg-accent text-foreground"
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <div>
                          <p>{opt.label}</p>
                          <p className="text-[10px] text-muted-foreground font-normal">{opt.desc}</p>
                        </div>
                      </div>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <Separator className="bg-sidebar-border/40 my-1" />

          {/* User Account / Cashier Profile Block */}
          {user && (() => {
            const displayName = user.full_name || user.email || "User"
            const nameParts = displayName.split(" ")
            const initials = getInitials(nameParts[0] || "U", nameParts.slice(1).join(" ") || "")

            return (
              <div className="flex items-center justify-between rounded-lg">
                <div className="flex items-center w-full min-w-0">
                  {/* Fixed Avatar Icon Column */}
                  <div className="flex h-10 w-14 shrink-0 items-center justify-center">
                    <Avatar className="h-7 w-7 border border-sidebar-border">
                      <AvatarFallback className="text-[11px] bg-primary text-primary-foreground font-bold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                  </div>

                  {/* User Details */}
                  <div
                    className={cn(
                      "flex-1 overflow-hidden transition-all duration-200 ease-out",
                      isDesktopExpanded ? "max-w-[120px] opacity-100 translate-x-0" : "max-w-0 opacity-0 -translate-x-1.5"
                    )}
                  >
                    <p className="text-xs font-semibold text-foreground truncate">{displayName}</p>
                    <p className="text-[10px] text-muted-foreground capitalize truncate">{user.role}</p>
                  </div>

                  {/* Sign Out Action Button */}
                  <div
                    className={cn(
                      "overflow-hidden transition-all duration-200 ease-out",
                      isDesktopExpanded ? "opacity-100 translate-x-0" : "max-w-0 opacity-0 pointer-events-none"
                    )}
                  >
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={signOut}
                      aria-label="Sign out"
                      title="Sign out"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )
          })()}
        </div>
      </aside>
    </TooltipProvider>
  )
}
