"use client"

import * as React from "react"
import { useTheme } from "./theme-provider"
import { Button } from "@/components/ui/button"
import { Sun, Moon, Laptop, Check } from "lucide-react"
import { cn } from "@/lib/utils"

interface ThemeToggleProps {
  className?: string
  align?: "left" | "right"
}

export function ThemeToggle({ className, align = "right" }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const [open, setOpen] = React.useState(false)
  const menuRef = React.useRef<HTMLDivElement>(null)

  // Close when clicking outside
  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside)
      return () => document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [open])

  // Keyboard navigation & shortcut: Alt+T or Ctrl+T to toggle
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault()
        const nextTheme = theme === "light" ? "dark" : theme === "dark" ? "system" : "light"
        setTheme(nextTheme)
      }
      if (e.key === "Escape" && open) {
        setOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [theme, open, setTheme])

  return (
    <div className={cn("relative inline-block text-left", className)} ref={menuRef}>
      <Button
        variant="ghost"
        size="icon"
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Change theme. Current theme is ${theme} (${resolvedTheme})`}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`Theme: ${theme.charAt(0).toUpperCase() + theme.slice(1)} (Ctrl+J)`}
        className="h-10 w-10 rounded-xl transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
      >
        {resolvedTheme === "dark" ? (
          <Moon className="h-4 w-4 text-primary transition-transform duration-200" />
        ) : (
          <Sun className="h-4 w-4 text-amber-500 transition-transform duration-200" />
        )}
      </Button>

      {open && (
        <div
          role="menu"
          aria-orientation="vertical"
          className={cn(
            "absolute z-50 mt-2 w-38 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl ring-1 ring-black/5 animate-in fade-in-0 zoom-in-95",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Theme
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTheme("light")
              setOpen(false)
            }}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer",
              theme === "light"
                ? "bg-primary/10 text-primary font-semibold"
                : "hover:bg-accent text-foreground"
            )}
          >
            <div className="flex items-center gap-2">
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              <span>Light</span>
            </div>
            {theme === "light" && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTheme("dark")
              setOpen(false)
            }}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer",
              theme === "dark"
                ? "bg-primary/10 text-primary font-semibold"
                : "hover:bg-accent text-foreground"
            )}
          >
            <div className="flex items-center gap-2">
              <Moon className="h-3.5 w-3.5 text-primary" />
              <span>Dark</span>
            </div>
            {theme === "dark" && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setTheme("system")
              setOpen(false)
            }}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer",
              theme === "system"
                ? "bg-primary/10 text-primary font-semibold"
                : "hover:bg-accent text-foreground"
            )}
          >
            <div className="flex items-center gap-2">
              <Laptop className="h-3.5 w-3.5 text-muted-foreground" />
              <span>System</span>
            </div>
            {theme === "system" && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Segmented control button group for settings pages
 */
export function ThemeSegmented({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()

  const options: Array<{ value: "light" | "dark" | "system"; label: string; icon: React.ElementType }> = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Laptop },
  ]

  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      className={cn("inline-flex items-center rounded-xl bg-muted p-1 border", className)}
    >
      {options.map((opt) => {
        const Icon = opt.icon
        const isActive = theme === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setTheme(opt.value)}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer",
              isActive
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon
              className={cn(
                "h-3.5 w-3.5",
                opt.value === "light" && isActive && "text-amber-500",
                opt.value === "dark" && isActive && "text-primary"
              )}
            />
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
