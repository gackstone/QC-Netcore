import { create } from "zustand"
import type { SidebarMode, SidebarState } from "@/types/sidebar"

const STORAGE_KEY = "quantum-sidebar-mode"
const TABLET_STORAGE_KEY = "quantum-tablet-sidebar"

function getInitialMode(): SidebarMode {
  return "hover"
}

export function getSavedSidebarMode(): SidebarMode {
  if (typeof window === "undefined") return "hover"
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as SidebarMode | null
    if (saved === "hover" || saved === "expanded" || saved === "collapsed") {
      return saved
    }
  } catch {
    // LocalStorage unavailable
  }
  return "hover"
}

export function getSavedTabletExpanded(): boolean {
  if (typeof window === "undefined") return false
  try {
    const saved = localStorage.getItem(TABLET_STORAGE_KEY)
    if (saved !== null) {
      return saved === "true"
    }
  } catch {
    // LocalStorage unavailable
  }
  return false
}

export const useSidebarStore = create<SidebarState>((set) => ({
  mode: getInitialMode(),
  isHovered: false,
  isMobileOpen: false,
  isMenuOpen: false,
  isTabletExpanded: false,

  setMode: (mode) => {
    try {
      localStorage.setItem(STORAGE_KEY, mode)
    } catch {
      // Ignore
    }
    set({ mode })
  },

  setHovered: (isHovered) => set({ isHovered }),
  setMobileOpen: (isMobileOpen) => set({ isMobileOpen }),
  toggleMobileOpen: () => set((state) => ({ isMobileOpen: !state.isMobileOpen })),
  setMenuOpen: (isMenuOpen) => set({ isMenuOpen }),

  setTabletExpanded: (isTabletExpanded) => {
    try {
      localStorage.setItem(TABLET_STORAGE_KEY, String(isTabletExpanded))
    } catch {
      // Ignore
    }
    set({ isTabletExpanded })
  },

  toggleTabletExpanded: () =>
    set((state) => {
      const next = !state.isTabletExpanded
      try {
        localStorage.setItem(TABLET_STORAGE_KEY, String(next))
      } catch {
        // Ignore
      }
      return { isTabletExpanded: next }
    }),
}))
