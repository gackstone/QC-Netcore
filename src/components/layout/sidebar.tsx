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
import { useMediaQuery } from "@/hooks/use-media-query"
import {
  useSidebarStore,
  getSavedSidebarMode,
  getSavedTabletExpanded,
} from "@/stores/sidebar-store"
import type { SidebarMode } from "@/types/sidebar"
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
  LogOut,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  MousePointer,
  Check,
} from "lucide-react"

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

// Navigation structure divided into operational and administrative groups
const OPERATIONAL_ITEMS = [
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

const ADMIN_ITEMS = [
  { label: "Branches", href: "/branches", icon: "Building2", exact: false },
  { label: "Users", href: "/users", icon: "UserCog", exact: false },
  { label: "Roles", href: "/roles", icon: "Shield", exact: false },
  { label: "Settings", href: "/settings", icon: "Settings", exact: false },
]

export function Sidebar() {
  const pathname = usePathname()
  const { user, signOut } = useAuth()
  const asideRef = React.useRef<HTMLElement>(null)

  // Breakpoints: Mobile < 640px, Tablet 640-1023px, Desktop >= 1024px
  const isTablet = useMediaQuery("(min-width: 640px) and (max-width: 1023px)")
  const isMobileView = useMediaQuery("(max-width: 639px)")

  const {
    mode,
    isHovered,
    isMobileOpen,
    isMenuOpen,
    isTabletExpanded,
    setMode,
    setHovered,
    setMobileOpen,
    setMenuOpen,
    setTabletExpanded,
    toggleTabletExpanded,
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
    const savedTablet = getSavedTabletExpanded()
    if (savedTablet !== isTabletExpanded) {
      setTabletExpanded(savedTablet)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Synchronize menu open state to prevent hover collapse when choosing sidebar mode
  React.useEffect(() => {
    setMenuOpen(modeMenuOpen)
  }, [modeMenuOpen, setMenuOpen])

  // Close mode menu when clicking outside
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

  // Close mobile drawer on Escape key
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (isMobileView && isMobileOpen) {
          setMobileOpen(false)
        }
        if (modeMenuOpen) {
          setModeMenuOpen(false)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isMobileView, isMobileOpen, modeMenuOpen, setMobileOpen])

  // Lock body scroll on mobile when drawer is open
  React.useEffect(() => {
    if (isMobileView && isMobileOpen) {
      const original = document.body.style.overflow
      document.body.style.overflow = "hidden"
      return () => {
        document.body.style.overflow = original
      }
    }
  }, [isMobileView, isMobileOpen])

  // Close mobile drawer on route change
  React.useEffect(() => {
    if (isMobileView) {
      setMobileOpen(false)
    }
  }, [pathname, isMobileView, setMobileOpen])

  // Focus trap for mobile drawer (< 640px)
  React.useEffect(() => {
    if (isMobileView && isMobileOpen) {
      const aside = asideRef.current
      if (!aside) return

      // Move focus into the drawer
      const focusableElements = aside.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      if (focusableElements.length > 0) {
        focusableElements[0].focus()
      }

      const handleTabKey = (e: KeyboardEvent) => {
        if (e.key !== "Tab") return
        const focusables = aside.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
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
        window.removeEventListener("keydown", handleTabKey)
        // Return focus to hamburger trigger button
        document.getElementById("header-menu-button")?.focus()
      }
    }
  }, [isMobileView, isMobileOpen])

  // Desktop hover intent timers: 100ms enter delay, 150ms leave delay
  const handlePointerEnter = React.useCallback(() => {
    if (mode !== "hover" || isMobileView || isTablet) return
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
  }, [mode, isMobileView, isTablet, setHovered])

  const handlePointerLeave = React.useCallback(() => {
    if (mode !== "hover" || isMobileView || isTablet) return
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
  }, [mode, isMobileView, isTablet, isMenuOpen, setHovered])

  // Desktop focus-within handlers for keyboard accessibility
  const handleFocus = () => {
    if (mode === "hover" && !isMobileView && !isTablet) {
      setIsFocusWithin(true)
      setHovered(true)
    }
  }

  const handleBlur = (e: React.FocusEvent) => {
    if (mode === "hover" && !isMobileView && !isTablet) {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
        setIsFocusWithin(false)
        if (!isMenuOpen) {
          setHovered(false)
        }
      }
    }
  }

  // Calculate visual expanded state per viewport tier
  const isDesktop = !isMobileView && !isTablet
  const isDesktopExpanded =
    mode === "expanded"
      ? true
      : mode === "collapsed"
        ? false
        : isHovered || isFocusWithin || isMenuOpen

  const isExpanded = isMobileView
    ? isMobileOpen
    : isTablet
      ? isTabletExpanded
      : isDesktopExpanded

  // Handle "<" collapse button action
  const handleToggle = () => {
    if (isMobileView) {
      setMobileOpen(false)
    } else if (isTablet) {
      toggleTabletExpanded()
    }
  }

  // Role filtering
  const canAccess = React.useCallback(
    (href: string) => {
      if (!user) return false
      if (user.role === "cashier") {
        return ["/pos", "/sales"].includes(href)
      }
      if (["/branches", "/users", "/roles", "/settings"].includes(href)) {
        return ["owner", "admin"].includes(user.role)
      }
      if (["/reports"].includes(href)) {
        return ["owner", "admin", "manager"].includes(user.role)
      }
      return true
    },
    [user]
  )

  const visibleOperational = OPERATIONAL_ITEMS.filter((i) => canAccess(i.href))
  const visibleAdmin = ADMIN_ITEMS.filter((i) => canAccess(i.href))

  const isRouteActive = React.useCallback(
    (href: string, exact: boolean) => {
      if (exact) return pathname === href
      return pathname === href || pathname.startsWith(`${href}/`)
    },
    [pathname]
  )

  const renderNavItem = (item: { label: string; href: string; icon: string; exact: boolean }) => {
    const Icon = iconMap[item.icon]
    const active = isRouteActive(item.href, item.exact)

    const isLabelVisible = isMobileView
      ? true // In open mobile drawer, always show full label next to icon
      : isTablet
        ? isTabletExpanded
        : isDesktopExpanded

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
            isLabelVisible
              ? "max-w-[160px] opacity-100 translate-x-0"
              : "max-w-0 opacity-0 -translate-x-1.5 pointer-events-none"
          )}
        >
          {item.label}
        </span>
      </Link>
    )

    // In rail/collapsed mode on tablet or desktop, wrap in Radix Tooltip
    const shouldShowTooltip =
      (isTablet && !isTabletExpanded) || (isDesktop && mode === "collapsed" && !isHovered)

    if (shouldShowTooltip) {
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
      {/* 1. Mobile Backdrop (< 640px only) */}
      {isMobileOpen && (
        <div
          role="presentation"
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs transition-opacity duration-200 animate-in fade-in sm:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* 2. Desktop Layout Placeholder Wrapper (>= 1024px) - FROZEN */}
      <div
        aria-hidden="true"
        className={cn(
          "hidden lg:block shrink-0 transition-[width] duration-200 ease-out",
          mode === "expanded" ? "w-56" : "w-14"
        )}
      />

      {/* 3. Tablet Layout Placeholder Wrapper (640px-1023px): pushes content smoothly */}
      <div
        aria-hidden="true"
        className={cn(
          "hidden sm:block lg:hidden shrink-0 transition-[width] duration-200 ease-out",
          isTabletExpanded ? "w-60" : "w-16"
        )}
      />

      {/* 4. Supabase-Style Navigation Sidebar */}
      <aside
        id="main-sidebar"
        ref={asideRef}
        role={isMobileView ? "dialog" : undefined}
        aria-modal={isMobileView && isMobileOpen ? "true" : undefined}
        aria-label="Navigation menu"
        data-state={isExpanded ? "expanded" : "collapsed"}
        data-mode={mode}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(
          "fixed top-0 bottom-0 left-0 flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
          "transition-all duration-200 ease-out",
          // Mobile drawer (< 640px)
          "z-50 w-72 max-w-[85vw] -translate-x-full shadow-2xl",
          isMobileOpen && "translate-x-0",
          // Tablet docked rail / expanded (640px - 1023px)
          "sm:z-40 sm:translate-x-0 sm:shadow-none",
          isTablet && (isTabletExpanded ? "sm:w-60" : "sm:w-16"),
          // Desktop rail / overlay styling (>= 1024px) - FROZEN
          "lg:z-40 lg:translate-x-0",
          isDesktopExpanded ? "lg:w-56 lg:shadow-2xl lg:shadow-black/25" : "lg:w-14 lg:shadow-none",
          mode === "hover" && isDesktopExpanded && "lg:ring-1 lg:ring-border/20"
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
                isExpanded ? "max-w-[150px] opacity-100 translate-x-0" : "max-w-0 opacity-0 -translate-x-1.5"
              )}
            >
              <span className="font-bold tracking-tight text-sm text-foreground">Quantum POS</span>
            </div>
          </Link>

          {/* Mobile & Tablet "<" Toggle Button (hidden at >= 1024px to freeze desktop) */}
          <button
            type="button"
            onClick={handleToggle}
            aria-label={isExpanded ? "Collapse menu" : "Expand menu"}
            aria-expanded={isExpanded}
            aria-controls="main-sidebar"
            className="mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring lg:hidden cursor-pointer"
          >
            <ChevronLeft
              className={cn(
                "h-5 w-5 transition-transform duration-200 ease-out",
                // On tablet, rotate 180deg to point ">" when collapsed to rail
                isTablet && !isTabletExpanded && "rotate-180"
              )}
            />
          </button>
        </div>

        {/* Scrollable Navigation List (hidden scrollbar, natural scroll) */}
        <nav
          aria-label="Main Navigation"
          className="flex-1 overflow-y-auto overflow-x-hidden py-2 space-y-4 scrollbar-none"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {/* Operational Group */}
          <div className="px-1.5 space-y-0.5">
            {isExpanded && (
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
              {isExpanded && (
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
          <div className="relative hidden lg:block" ref={modeMenuRef}>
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
                  isExpanded ? "max-w-[140px] opacity-100 translate-x-0" : "max-w-0 opacity-0 -translate-x-1.5"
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

          <Separator className="bg-sidebar-border/40 my-1 hidden lg:block" />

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
                      isExpanded ? "max-w-[120px] opacity-100 translate-x-0" : "max-w-0 opacity-0 -translate-x-1.5"
                    )}
                  >
                    <p className="text-xs font-semibold text-foreground truncate">{displayName}</p>
                    <p className="text-[10px] text-muted-foreground capitalize truncate">{user.role}</p>
                  </div>

                  {/* Sign Out Action Button */}
                  <div
                    className={cn(
                      "overflow-hidden transition-all duration-200 ease-out",
                      isExpanded ? "opacity-100 translate-x-0" : "max-w-0 opacity-0 pointer-events-none"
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
