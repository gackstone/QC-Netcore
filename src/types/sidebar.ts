export type SidebarMode = "hover" | "expanded" | "collapsed"

export interface SidebarState {
  mode: SidebarMode
  isHovered: boolean
  isMobileOpen: boolean
  isMenuOpen: boolean
  setMode: (mode: SidebarMode) => void
  setHovered: (hovered: boolean) => void
  setMobileOpen: (open: boolean) => void
  toggleMobileOpen: () => void
  setMenuOpen: (open: boolean) => void
}
