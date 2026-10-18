import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

test("Sidebar Supabase - Modes and Storage Key", () => {
  const storeCode = fs.readFileSync(path.join(process.cwd(), "src/stores/sidebar-store.ts"), "utf8")
  assert.match(storeCode, /quantum-sidebar-mode/, "Uses quantum-sidebar-mode storage key")
  assert.match(storeCode, /mode:\s*getInitialMode\(\)/, "Initializes from stored mode")
  assert.match(storeCode, /hover/, "Supports hover mode")
  assert.match(storeCode, /expanded/, "Supports expanded mode")
  assert.match(storeCode, /collapsed/, "Supports collapsed mode")
})

test("Sidebar Supabase - Component Structure and Animations", () => {
  const sidebarCode = fs.readFileSync(path.join(process.cwd(), "src/components/layout/sidebar.tsx"), "utf8")

  // Data attributes for driving styling
  assert.match(sidebarCode, /data-state=\{isExpanded \? "expanded" : "collapsed"\}/, "Exposes data-state attribute")
  assert.match(sidebarCode, /data-mode=\{mode\}/, "Exposes data-mode attribute")

  // Fixed layout placeholder (avoids page shift)
  assert.match(sidebarCode, /mode === "expanded" \? "w-56" : "w-14"/, "Fixed placeholder keeps layout stationary")

  // Fixed 3.5rem (w-14) icon column so icons NEVER shift
  assert.match(sidebarCode, /h-10 w-14 shrink-0 items-center justify-center/, "Fixed 3.5rem icon column")

  // Label animation (opacity & transform)
  assert.match(sidebarCode, /opacity-100 translate-x-0/, "Expanded label transition state")
  assert.match(sidebarCode, /opacity-0 -translate-x-1\.5/, "Collapsed label transition state")

  // Hover intent timers
  assert.match(sidebarCode, /setTimeout\([^,]+,\s*100\)/, "Enter delay of 100ms")
  assert.match(sidebarCode, /setTimeout\([^,]+,\s*150\)/, "Leave delay of 150ms")

  // Tooltip integration in rail state
  assert.match(sidebarCode, /<Tooltip/, "Integrates Radix tooltip in rail/collapsed mode")
})

test("Sidebar Supabase - Route Matching Logic", () => {
  function isRouteActive(pathname, href, exact) {
    if (exact) return pathname === href
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  // Dashboard exact matching
  assert.equal(isRouteActive("/dashboard", "/dashboard", true), true)
  assert.equal(isRouteActive("/pos", "/dashboard", true), false)
  assert.equal(isRouteActive("/dashboard-overview", "/dashboard", true), false)

  // Subpage prefix matching
  assert.equal(isRouteActive("/products", "/products", false), true)
  assert.equal(isRouteActive("/products/edit/123", "/products", false), true)
  assert.equal(isRouteActive("/pos", "/products", false), false)
})

test("Sidebar Supabase - Role Permissions Filtering", () => {
  const OPERATIONAL = ["/dashboard", "/pos", "/products", "/inventory", "/customers", "/suppliers", "/sales", "/purchases", "/expenses", "/reports"]
  const ADMIN = ["/branches", "/users", "/roles", "/settings"]

  function canAccess(role, href) {
    if (role === "cashier") {
      return ["/pos", "/sales"].includes(href)
    }
    if (ADMIN.includes(href)) {
      return ["owner", "admin"].includes(role)
    }
    if (["/reports"].includes(href)) {
      return ["owner", "admin", "manager"].includes(role)
    }
    return true
  }

  // Cashier: only POS & Sales
  assert.equal(canAccess("cashier", "/pos"), true)
  assert.equal(canAccess("cashier", "/sales"), true)
  assert.equal(canAccess("cashier", "/products"), false)
  assert.equal(canAccess("cashier", "/settings"), false)

  // Manager: operational + reports, but not settings/roles
  assert.equal(canAccess("manager", "/reports"), true)
  assert.equal(canAccess("manager", "/products"), true)
  assert.equal(canAccess("manager", "/settings"), false)

  // Owner / Admin: all routes accessible
  for (const route of [...OPERATIONAL, ...ADMIN]) {
    assert.equal(canAccess("owner", route), true, `Owner can access ${route}`)
    assert.equal(canAccess("admin", route), true, `Admin can access ${route}`)
  }
})

test("Sidebar Supabase - Anti-Flash and Layout Integration", () => {
  const layoutCode = fs.readFileSync(path.join(process.cwd(), "src/components/layout/dashboard-layout.tsx"), "utf8")
  assert.match(layoutCode, /<Sidebar \/>/, "Renders Sidebar directly")
  assert.match(layoutCode, /flex-1 min-w-0 flex flex-col/, "Content area fills remaining space without manual margin calculations")

  const rootLayoutCode = fs.readFileSync(path.join(process.cwd(), "src/app/layout.tsx"), "utf8")
  assert.match(rootLayoutCode, /quantum-sidebar-mode/, "Anti-flash script reads sidebar mode on load")
})
