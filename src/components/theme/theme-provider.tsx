"use client"

import * as React from "react"
import type { Theme, ResolvedTheme, ThemeContextValue } from "@/types/theme"

const STORAGE_KEY = "quantum-theme"
const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined)

export function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function applyTheme(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return

  const root = document.documentElement
  root.setAttribute("data-theme", resolved)
  if (resolved === "dark") {
    root.classList.add("dark")
  } else {
    root.classList.remove("dark")
  }
  root.style.colorScheme = resolved

  // Update mobile browser status bar/theme-color
  const metaThemeColor = document.querySelector('meta[name="theme-color"]')
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", resolved === "dark" ? "#030712" : "#f8fafc")
  }
}

interface ThemeProviderProps {
  children: React.ReactNode
  defaultTheme?: Theme
  storageKey?: string
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = STORAGE_KEY,
}: ThemeProviderProps) {
  const [theme, setThemeState] = React.useState<Theme>(defaultTheme)
  const [resolvedTheme, setResolvedTheme] = React.useState<ResolvedTheme>(
    defaultTheme === "light" ? "light" : "dark"
  )

  const setTheme = React.useCallback(
    (newTheme: Theme) => {
      setThemeState(newTheme)
      try {
        localStorage.setItem(storageKey, newTheme)
      } catch {
        // LocalStorage quota or privacy mode
      }

      const nextResolved: ResolvedTheme =
        newTheme === "system" ? getSystemTheme() : newTheme
      setResolvedTheme(nextResolved)
      applyTheme(nextResolved)
    },
    [storageKey]
  )

  // Hydrate saved theme after mount and subscribe to system media query / multi-tab storage changes
  React.useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)")

    const syncFromStorage = () => {
      let currentTheme: Theme = defaultTheme
      try {
        const saved = localStorage.getItem(storageKey) as Theme | null
        if (saved === "light" || saved === "dark" || saved === "system") {
          currentTheme = saved
        }
      } catch {
        // Ignore storage access errors
      }
      const nextResolved: ResolvedTheme =
        currentTheme === "system" ? (mediaQuery.matches ? "dark" : "light") : currentTheme
      setThemeState(currentTheme)
      setResolvedTheme(nextResolved)
      applyTheme(nextResolved)
    }

    // Defer initial hydration sync to microtask so SSR and first client render match cleanly
    const timer = window.setTimeout(syncFromStorage, 0)

    const handleMediaChange = (e: MediaQueryListEvent) => {
      const currentSaved = (localStorage.getItem(storageKey) as Theme) || defaultTheme
      if (currentSaved === "system") {
        const nextResolved: ResolvedTheme = e.matches ? "dark" : "light"
        setResolvedTheme(nextResolved)
        applyTheme(nextResolved)
      }
    }

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === storageKey && e.newValue) {
        const nextTheme = e.newValue as Theme
        if (nextTheme === "light" || nextTheme === "dark" || nextTheme === "system") {
          setThemeState(nextTheme)
          const nextResolved: ResolvedTheme =
            nextTheme === "system" ? getSystemTheme() : nextTheme
          setResolvedTheme(nextResolved)
          applyTheme(nextResolved)
        }
      }
    }

    mediaQuery.addEventListener("change", handleMediaChange)
    window.addEventListener("storage", handleStorageChange)

    return () => {
      window.clearTimeout(timer)
      mediaQuery.removeEventListener("change", handleMediaChange)
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [storageKey, defaultTheme])

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
    }),
    [theme, resolvedTheme, setTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = React.useContext(ThemeContext)
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }
  return context
}
