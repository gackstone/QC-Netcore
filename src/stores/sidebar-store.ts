import { create } from "zustand"
import type { SidebarMode, SidebarState } from "@/types/sidebar"

const STORAGE_KEY = "quantum-sidebar-mode"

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

export const useSidebarStore = create<SidebarState>((set) => ({
  mode: getInitialMode(),
  isHovered: false,
  isMobileOpen: false,
  isMenuOpen: false,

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
}))
