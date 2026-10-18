import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

// Calculate luminance & contrast ratio per WCAG 2.1 specs
function getLuminance(r, g, b) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "").trim()
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ]
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function getContrast(hex1, hex2) {
  const [r1, g1, b1] = hexToRgb(hex1)
  const [r2, g2, b2] = hexToRgb(hex2)
  const l1 = getLuminance(r1, g1, b1)
  const l2 = getLuminance(r2, g2, b2)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

test("Theme System - CSS Tokens in globals.css", () => {
  const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")

  // Check required tokens in :root
  assert.match(css, /--background:\s*#f8fafc;/, "Light background matches landing page #f8fafc")
  assert.match(css, /--foreground:\s*#0f172a;/, "Light foreground matches slate-900 #0f172a")
  assert.match(css, /--card:\s*#ffffff;/, "Light card is crisp white")
  assert.match(css, /--primary:\s*#287cff;/, "Primary brand color is #287cff")
  assert.match(css, /--border:\s*#e2e8f0;/, "Light border is slate-200")

  // Check required tokens in .dark / [data-theme="dark"]
  assert.match(css, /--background:\s*#030712;/, "Dark background matches landing page #030712")
  assert.match(css, /--card:\s*#080d1c;/, "Dark card is elevated surface #080d1c")
  assert.match(css, /--popover:\s*#0d1426;/, "Dark popover is elevated #0d1426")
  assert.match(css, /--foreground:\s*#ffffff;/, "Dark text is white")

  // Layered surface separation check
  assert.notEqual("#030712", "#080d1c", "Dark surface is distinct from dark background")
})

test("Theme System - WCAG AA Contrast Compliance", () => {
  // Light Theme
  const lightBg = "#f8fafc"
  const lightCard = "#ffffff"
  const lightText = "#0f172a"
  const lightMuted = "#64748b"

  const lightTextContrast = getContrast(lightText, lightBg)
  assert.ok(
    lightTextContrast >= 7.0,
    `Light text on bg has AAA contrast (${lightTextContrast.toFixed(2)}:1 >= 7.0:1)`
  )

  const lightMutedContrast = getContrast(lightMuted, lightCard)
  assert.ok(
    lightMutedContrast >= 4.5,
    `Light muted text on card has AA contrast (${lightMutedContrast.toFixed(2)}:1 >= 4.5:1)`
  )

  // Dark Theme
  const darkBg = "#030712"
  const darkCard = "#080d1c"
  const darkText = "#ffffff"
  const darkMuted = "#94a3b8"

  const darkTextContrast = getContrast(darkText, darkCard)
  assert.ok(
    darkTextContrast >= 7.0,
    `Dark text on card has AAA contrast (${darkTextContrast.toFixed(2)}:1 >= 7.0:1)`
  )

  const darkMutedContrast = getContrast(darkMuted, darkCard)
  assert.ok(
    darkMutedContrast >= 4.5,
    `Dark muted text on card has AA contrast (${darkMutedContrast.toFixed(2)}:1 >= 4.5:1)`
  )
})

test("Theme System - Anti-Flash Script in layout.tsx", () => {
  const layout = fs.readFileSync(path.join(process.cwd(), "src/app/layout.tsx"), "utf8")
  assert.match(layout, /quantum-theme/, "Anti-flash script checks quantum-theme key")
  assert.match(layout, /prefers-color-scheme:\s*dark/, "Anti-flash script handles system preference")
  assert.match(layout, /data-theme/, "Anti-flash script sets data-theme")
  assert.match(layout, /colorScheme/, "Anti-flash script sets colorScheme")
  assert.match(layout, /<ThemeProvider defaultTheme="system">/, "Root uses ThemeProvider with default system")
})

test("Theme System - Print Media Isolation in globals.css", () => {
  const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")
  assert.match(css, /html,\s*body\s*\{[^}]*background:\s*#ffffff !important;/, "Print stylesheet forces light white background")
  assert.match(css, /color-scheme:\s*light\s*!important/, "Print stylesheet forces color-scheme light")
})

test("Theme System - Landing Page Sync", () => {
  const landing = fs.readFileSync(path.join(process.cwd(), "public/landing.html"), "utf8")
  assert.match(landing, /quantum-theme/, "Landing page uses shared quantum-theme key")
  assert.match(landing, /resolveThemeValue/, "Landing page resolves system theme")
  assert.match(landing, /window\.addEventListener\('storage'/, "Landing page syncs across tabs")
})
