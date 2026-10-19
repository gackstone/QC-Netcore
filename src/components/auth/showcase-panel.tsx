"use client"

import type { CSSProperties } from "react"
import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  ScanBarcode,
  Package,
  PackagePlus,
  Settings,
  ShoppingCart,
  Smartphone,
  Store,
  Tag,
  UserCog,
  Users,
  Wrench,
  Receipt,
  Search,
  Bell,
} from "lucide-react"
import { cn } from "@/lib/utils"

type ShowcaseVariant = "login" | "setup"

interface ShowcaseCard {
  key: string
  icon: React.ElementType
  title: string
  subtitle: string
  className: string
  xl?: boolean
}

const LOGIN_CARDS: ShowcaseCard[] = [
  {
    key: "mpesa",
    icon: Smartphone,
    title: "M-Pesa STK Push",
    subtitle: "Accept instant mobile payments",
    className: "left-[4%] top-[7%]",
  },
  {
    key: "products",
    icon: Package,
    title: "Products & Services",
    subtitle: "Sell products, services or both",
    className: "left-[35%] top-[2%] hidden xl:flex",
  },
  {
    key: "barcode",
    icon: ScanBarcode,
    title: "Phone Barcode Scanning",
    subtitle: "Scan products from your phone",
    className: "right-[2%] top-[7%]",
  },
  {
    key: "mobile-pos",
    icon: Smartphone,
    title: "Mobile POS",
    subtitle: "Sell anywhere from your phone",
    className: "left-[3%] top-[44%]",
  },
  {
    key: "inventory",
    icon: Boxes,
    title: "Smart Inventory",
    subtitle: "Track stock in real time",
    className: "right-[3%] top-[46%]",
  },
  {
    key: "multi-branch",
    icon: Store,
    title: "Multi-Branch",
    subtitle: "Manage all branches in one place",
    className: "left-[4%] top-[83%]",
  },
  {
    key: "business",
    icon: Tag,
    title: "Built for Your Business",
    subtitle: "Retail, restaurant, garage & more",
    className: "left-[35%] top-[88%] hidden xl:flex",
  },
  {
    key: "analytics",
    icon: BarChart3,
    title: "Real-Time Analytics",
    subtitle: "Know your business performance",
    className: "right-[2%] top-[83%]",
  },
]

const SETUP_CARDS: ShowcaseCard[] = LOGIN_CARDS.filter((c) =>
  ["mobile-pos", "inventory", "multi-branch", "analytics"].includes(c.key)
).map((c) => ({
  ...c,
  className: c.className
    .replace("top-[44%]", "top-[7%]")
    .replace("top-[46%]", "top-[8%]")
    .replace("top-[83%]", "top-[76%]"),
}))

const SIDEBAR_ITEMS = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "POS", icon: ShoppingCart },
  { label: "Products", icon: Package },
  { label: "Services", icon: Wrench },
  { label: "Inventory", icon: Boxes },
  { label: "Customers", icon: Users },
  { label: "Suppliers", icon: PackagePlus },
  { label: "Purchases", icon: Receipt },
  { label: "Expenses", icon: Tag },
  { label: "Reports", icon: BarChart3 },
  { label: "Users", icon: UserCog },
  { label: "Settings", icon: Settings },
]

const KPIS = [
  { label: "Total Sales", value: "KES 45,231.00", delta: "↑ 12.4% vs last week" },
  { label: "Orders", value: "128", delta: "↑ 8.1% vs last week" },
  { label: "Total Customers", value: "86", delta: "↑ 4.9% vs last week" },
  { label: "Net Profit", value: "KES 15,820.00", delta: "↑ 15.2% vs last week" },
]

const TOP_PRODUCTS = [
  { name: "Coca Cola 500ml", amount: "KES 4,250.00" },
  { name: "Fresh Milk 500ml", amount: "KES 3,180.00" },
  { name: "Bread Loaf", amount: "KES 2,475.00" },
  { name: "Sugar 1kg", amount: "KES 1,980.00" },
]

const TRANSACTIONS = [
  { id: "T989-00357", customer: "Walk-in Customer", total: "KES 1,250.00" },
  { id: "T989-00361", customer: "John Kamau", total: "KES 3,180.00" },
  { id: "T989-00365", customer: "Walk-in Customer", total: "KES 2,475.00" },
]

const PHONE_PRODUCTS = [
  { name: "Coca-Cola 500ml", price: "KES 4,175.00", swatch: "#dc2626" },
  { name: "Fresh Milk 500ml", price: "KES 3,080.00", swatch: "#2563eb" },
  { name: "Bread Loaf", price: "KES 2,475.00", swatch: "#d97706" },
  { name: "Sugar 1kg", price: "KES 1,980.00", swatch: "#7c3aed" },
  { name: "Bandari Corned", price: "KES 4,000.00", swatch: "#16a34a" },
]

function TabletMock() {
  return (
    <div className="w-[340px] shrink-0 rounded-[16px] bg-[#0b0f17] p-[5px] shadow-[0_28px_60px_rgba(15,23,42,0.28)] dark:shadow-[0_28px_60px_rgba(0,0,0,0.6)]">
      <div className="flex h-[258px] overflow-hidden rounded-[12px] bg-[#f8fafc]">
        {/* Sidebar */}
        <div className="w-[74px] shrink-0 bg-[#0d1119] px-1.5 py-2">
          <div className="mb-2 flex items-center gap-1 px-0.5">
            <img src="/logo.png" alt="" className="h-2.5 w-2.5" />
            <span className="text-[5.5px] font-bold text-white">Quantum POS</span>
          </div>
          <nav className="space-y-[1.5px]">
            {SIDEBAR_ITEMS.map((item, i) => {
              const Icon = item.icon
              const active = i === 0
              return (
                <div
                  key={item.label}
                  className={cn(
                    "flex items-center gap-1 rounded px-1 py-[2.5px] text-[5.5px]",
                    active
                      ? "bg-white/10 font-semibold text-white"
                      : "text-slate-400"
                  )}
                >
                  <Icon className="h-[7px] w-[7px]" />
                  <span>{item.label}</span>
                </div>
              )
            })}
          </nav>
          <div className="mt-3 flex items-center gap-1 border-t border-white/10 px-0.5 pt-1.5">
            <div className="grid h-3 w-3 place-items-center rounded-full bg-[#287cff] text-[4px] font-bold text-white">
              A
            </div>
            <div className="leading-tight">
              <p className="text-[4.5px] font-semibold text-white">Nakuru Supermart</p>
              <p className="text-[4px] text-slate-400">Admin</p>
            </div>
          </div>
        </div>

        {/* Main */}
        <div className="flex-1 px-2 py-1.5">
          {/* Topbar */}
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[7.5px] font-bold text-slate-900">Dashboard</span>
            <div className="flex items-center gap-1">
              <div className="flex h-[11px] w-[86px] items-center gap-1 rounded-full border border-slate-200 bg-white px-1">
                <Search className="h-[6px] w-[6px] text-slate-400" />
                <span className="text-[4.5px] text-slate-400">
                  Search products, customers...
                </span>
              </div>
              <Bell className="h-[7px] w-[7px] text-slate-500" />
              <div className="flex items-center gap-0.5 rounded-full bg-[#0f172a] px-1 py-[1.5px]">
                <span className="text-[4px] text-slate-300">Today, May 12, 2025</span>
              </div>
            </div>
          </div>

          {/* KPIs */}
          <div className="mb-1.5 grid grid-cols-4 gap-1">
            {KPIS.map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-md border border-slate-200 bg-white px-1.5 py-1"
              >
                <p className="text-[4.5px] text-slate-500">{kpi.label}</p>
                <p className="mt-0.5 text-[7px] font-bold text-slate-900">{kpi.value}</p>
                <p className="text-[4px] font-medium text-emerald-600">{kpi.delta}</p>
              </div>
            ))}
          </div>

          {/* Chart + Top products */}
          <div className="mb-1.5 grid grid-cols-[1.4fr_1fr] gap-1">
            <div className="rounded-md border border-slate-200 bg-white p-1.5">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[5.5px] font-semibold text-slate-700">
                  Sales Overview
                </span>
                <span className="rounded border border-slate-200 px-1 py-[0.5px] text-[4px] text-slate-500">
                  This Week
                </span>
              </div>
              <svg viewBox="0 0 160 44" className="h-[44px] w-full">
                <polyline
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="1.5"
                  points="0,36 20,30 40,32 60,22 80,26 100,14 120,18 140,8 160,12"
                />
                <polyline
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  points="0,40 20,38 40,39 60,34 80,36 100,30 120,32 140,27 160,29"
                />
              </svg>
              <div className="flex justify-between text-[3.5px] text-slate-400">
                <span>MON</span>
                <span>TUE</span>
                <span>WED</span>
                <span>THU</span>
                <span>FRI</span>
                <span>SAT</span>
                <span>SUN</span>
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-white p-1.5">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[5.5px] font-semibold text-slate-700">
                  Top Selling Products
                </span>
                <span className="text-[4px] text-slate-400">View all</span>
              </div>
              <div className="space-y-[3px]">
                {TOP_PRODUCTS.map((product) => (
                  <div
                    key={product.name}
                    className="flex items-center justify-between border-b border-slate-100 pb-[2px] last:border-0"
                  >
                    <div className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" />
                      <span className="text-[4.5px] text-slate-600">{product.name}</span>
                    </div>
                    <span className="text-[4.5px] font-semibold text-slate-800">
                      {product.amount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent transactions */}
          <div className="rounded-md border border-slate-200 bg-white p-1.5">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[5.5px] font-semibold text-slate-700">
                Recent Transactions
              </span>
              <span className="text-[4px] text-slate-400">View all</span>
            </div>
            <div className="grid grid-cols-[1.1fr_1.4fr_0.9fr_0.9fr_0.8fr] gap-1 border-b border-slate-100 pb-[2px] text-[4px] font-medium text-slate-400">
              <span>Transaction ID</span>
              <span>Customer</span>
              <span>Total</span>
              <span>Payment</span>
              <span>Status</span>
            </div>
            {TRANSACTIONS.map((tx) => (
              <div
                key={tx.id}
                className="grid grid-cols-[1.1fr_1.4fr_0.9fr_0.9fr_0.8fr] items-center gap-1 py-[2px] text-[4.5px] text-slate-600"
              >
                <span className="font-medium text-slate-700">{tx.id}</span>
                <span>{tx.customer}</span>
                <span className="font-semibold text-slate-800">{tx.total}</span>
                <span>Cash</span>
                <span className="font-semibold text-emerald-600">Completed</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function PhoneMock() {
  return (
    <div className="w-[126px] shrink-0 rounded-[20px] bg-[#0b0f17] p-[4px] shadow-[0_24px_50px_rgba(15,23,42,0.3)] dark:shadow-[0_24px_50px_rgba(0,0,0,0.65)]">
      <div className="flex h-[262px] flex-col overflow-hidden rounded-[16px] bg-white">
        {/* Header */}
        <div className="flex items-center justify-between px-2 pb-1 pt-2">
          <span className="text-[7px] font-bold text-slate-900">POS</span>
          <div className="flex items-center gap-1">
            <Search className="h-[7px] w-[7px] text-slate-500" />
            <div className="h-[7px] w-[7px] rounded-full bg-slate-300" />
          </div>
        </div>

        {/* Tabs */}
        <div className="mx-2 mb-1 flex rounded-md bg-slate-100 p-[2px] text-[5px]">
          <span className="flex-1 rounded bg-white py-[2.5px] text-center font-semibold text-slate-900 shadow-sm">
            Products
          </span>
          <span className="flex-1 py-[2.5px] text-center text-slate-500">Services</span>
        </div>

        {/* Category chips */}
        <div className="mx-2 mb-1 flex gap-1 text-[4.5px]">
          {["Barcode", "Food", "Drinks"].map((chip, i) => (
            <span
              key={chip}
              className={cn(
                "rounded-full border px-1.5 py-[1.5px]",
                i === 0
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 text-slate-500"
              )}
            >
              {chip}
            </span>
          ))}
        </div>

        {/* Product rows */}
        <div className="flex-1 space-y-[3px] overflow-hidden px-2">
          {PHONE_PRODUCTS.map((product) => (
            <div
              key={product.name}
              className="flex items-center gap-1.5 border-b border-slate-100 pb-[3px]"
            >
              <span
                className="h-4 w-4 shrink-0 rounded-md"
                style={{ backgroundColor: product.swatch }}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[5px] font-medium text-slate-700">
                  {product.name}
                </p>
                <p className="text-[4.5px] text-slate-500">{product.price}</p>
              </div>
              <span className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border border-slate-200 text-[6px] text-slate-500">
                +
              </span>
            </div>
          ))}
        </div>

        {/* Total + checkout */}
        <div className="border-t border-slate-200 px-2 pb-1 pt-1">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[5px] text-slate-500">Total</span>
            <span className="text-[7px] font-bold text-slate-900">KES 1,770.00</span>
          </div>
          <div className="rounded-md bg-[#0f172a] py-[4px] text-center text-[6px] font-semibold text-white">
            Checkout
          </div>
        </div>

        {/* Bottom nav */}
        <div className="flex items-center justify-around border-t border-slate-100 bg-slate-50 px-1 py-[3px]">
          {[ShoppingCart, Receipt, Package, Users, Settings].map((Icon, i) => (
            <Icon
              key={i}
              className={cn("h-[7px] w-[7px]", i === 0 ? "text-slate-900" : "text-slate-400")}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function FeatureCard({
  card,
  index,
}: {
  card: ShowcaseCard
  index: number
}) {
  const Icon = card.icon
  const style: CSSProperties = { animationDelay: `${index * 0.65}s` }
  return (
    <div
      style={style}
      className={cn(
        "absolute z-10 flex w-[192px] items-start gap-2 rounded-xl border border-border/70 bg-card p-2 shadow-[0_6px_20px_rgba(15,23,42,0.07)] animate-[qcFloat_6s_ease-in-out_infinite] dark:shadow-[0_6px_20px_rgba(0,0,0,0.45)]",
        card.className
      )}
      aria-hidden="true"
    >
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border/70 bg-background">
        <Icon className="h-3 w-3 text-foreground" />
      </span>
      <span className="min-w-0 pt-0.5">
        <span className="block text-[11.5px] font-semibold leading-tight text-foreground">
          {card.title}
        </span>
        <span className="mt-0.5 block text-[9px] leading-[1.4] text-muted-foreground">
          {card.subtitle}
        </span>
      </span>
    </div>
  )
}

export function ShowcasePanel({ variant = "login" }: { variant?: ShowcaseVariant }) {
  const cards = variant === "setup" ? SETUP_CARDS : LOGIN_CARDS

  return (
    <div
      aria-hidden="true"
      className="relative hidden overflow-hidden border-l border-border bg-[#f6f7f9] lg:block dark:bg-[#070b16]"
    >
      {/* Soft ambient tints */}
      <div className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-[#287cff]/8 blur-[90px]" />
      <div className="pointer-events-none absolute -right-24 bottom-1/4 h-72 w-72 rounded-full bg-[#7c3cff]/8 blur-[90px]" />

      {/* Device mockups */}
      <div className="absolute left-1/2 top-1/2 z-[5] flex -translate-x-1/2 -translate-y-1/2 items-end gap-3 scale-[0.78] xl:scale-90 2xl:scale-100">
        <TabletMock />
        <PhoneMock />
      </div>

      {/* Feature cards */}
      {cards.map((card, index) => (
        <FeatureCard key={card.key} card={card} index={index} />
      ))}
    </div>
  )
}
