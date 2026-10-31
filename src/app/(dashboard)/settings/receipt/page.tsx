"use client"

import { useEffect, useState, useCallback } from "react"
import { useAuth } from "@/hooks/use-auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency } from "@/lib/utils"
import type { ReceiptSettings } from "@/types"
import toast from "react-hot-toast"
import { resolveClientErrorMessage } from "@/lib/user-messages"
import {
  Receipt,
  Save,
  Loader2,
  Printer,
  Sparkles,
  ArrowLeft,
  Settings2,
  CheckCircle2,
} from "lucide-react"
import Link from "next/link"

const DEFAULT_SETTINGS: ReceiptSettings = {
  ticket_prefix: "TKT",
  date_format: "YYYYMMDD",
  include_time: false,
  sequence_length: 4,
  paper_size: "80mm",
  show_logo: true,
  show_pin: true,
  show_cashier: true,
  show_customer: true,
  show_barcode: true,
  receipt_header: "Quantum Electronics",
  receipt_footer: "Thank you for shopping with us! Karibu tena.",
}

export default function ReceiptSettingsPage() {
  const { company, branch } = useAuth()
  const [settings, setSettings] = useState<ReceiptSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const fetchSettings = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/settings/receipt", { credentials: "same-origin" })
      if (res.ok) {
        const data = await res.json()
        if (data.settings) {
          setSettings({ ...DEFAULT_SETTINGS, ...data.settings })
        }
      }
    } catch {
      toast.error("Failed to load receipt settings")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/settings/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(settings),
      })

      const data = await res.json()
      if (res.ok && data.success) {
        toast.success("Receipt settings saved successfully!")
      } else {
        throw new Error(data.error || "Failed to save settings")
      }
    } catch (err: any) {
      toast.error(resolveClientErrorMessage(err, "UNEXPECTED_ERROR"))
    } finally {
      setSaving(false)
    }
  }

  // Generate live sample ticket preview
  const now = new Date()
  const dateStr =
    settings.date_format === "YYMMDD"
      ? `${now.getFullYear().toString().slice(2)}${(now.getMonth() + 1).toString().padStart(2, "0")}${now.getDate().toString().padStart(2, "0")}`
      : settings.date_format === "YYYYMMDD"
      ? `${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, "0")}${now.getDate().toString().padStart(2, "0")}`
      : ""
  const timeStr = settings.include_time ? `-${now.getHours().toString().padStart(2, "0")}${now.getMinutes().toString().padStart(2, "0")}` : ""
  const seqStr = "1".padStart(settings.sequence_length || 4, "0")
  const sampleTicket = `${(settings.ticket_prefix || "TKT").toUpperCase()}${dateStr ? `-${dateStr}` : ""}${timeStr}-${seqStr}`

  // Width for live preview
  const previewWidthClass =
    settings.paper_size === "58mm"
      ? "max-w-[270px] text-[11px]"
      : settings.paper_size === "A4"
      ? "max-w-[480px] text-sm"
      : "max-w-[320px] text-xs"

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              href="/settings"
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Settings
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Receipt & Ticketing Customization</h1>
          <p className="text-sm text-muted-foreground">
            Configure paper sizes, atomic ticket formats, and receipt layouts with real-time preview
          </p>
        </div>

        <Button
          onClick={handleSave}
          disabled={saving}
          className="gap-2 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 shadow-sm"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>Save Changes</span>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Form: Settings (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Printer & Paper Dimensions */}
          <Card className="border shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Printer className="h-4 w-4 text-primary" />
                Printer & Paper Format
              </CardTitle>
              <CardDescription className="text-xs">
                Select your default receipt format for thermal printers or standard paper
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="paper_size" className="text-xs font-semibold">
                  Default Paper Size
                </Label>
                <Select
                  value={settings.paper_size || "80mm"}
                  onValueChange={(val: any) =>
                    setSettings((s) => ({ ...s, paper_size: val }))
                  }
                >
                  <SelectTrigger id="paper_size" className="h-9 text-xs">
                    <SelectValue placeholder="Select paper size" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="58mm">58mm — Narrow POS Thermal (Mobile/Compact)</SelectItem>
                    <SelectItem value="80mm">80mm — Standard POS Thermal (Recommended)</SelectItem>
                    <SelectItem value="A4">A4 — Standard Office Full Page</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* 2. Ticket Number Sequencing Configuration */}
          <Card className="border shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-primary" />
                Atomic Ticket Numbering Pattern
              </CardTitle>
              <CardDescription className="text-xs">
                Configure prefix, date segments, and sequence padding generated for every sale
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ticket_prefix" className="text-xs font-semibold">
                    Ticket Prefix
                  </Label>
                  <Input
                    id="ticket_prefix"
                    value={settings.ticket_prefix || ""}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, ticket_prefix: e.target.value.toUpperCase() }))
                    }
                    placeholder="e.g. TKT, QE, POS"
                    className="h-9 text-xs font-mono uppercase"
                    maxLength={6}
                  />
                  <p className="text-[10px] text-muted-foreground">Up to 6 letters</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="date_format" className="text-xs font-semibold">
                    Date Segment
                  </Label>
                  <Select
                    value={settings.date_format || "YYYYMMDD"}
                    onValueChange={(val: any) =>
                      setSettings((s) => ({ ...s, date_format: val }))
                    }
                  >
                    <SelectTrigger id="date_format" className="h-9 text-xs">
                      <SelectValue placeholder="Date segment format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="YYYYMMDD">YYYYMMDD (e.g. {now.getFullYear()}1018)</SelectItem>
                      <SelectItem value="YYMMDD">YYMMDD (e.g. 261018)</SelectItem>
                      <SelectItem value="NONE">None (Prefix + Sequence only)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="seq_len" className="text-xs font-semibold">
                    Sequence Digits Length
                  </Label>
                  <Select
                    value={String(settings.sequence_length || 4)}
                    onValueChange={(val) =>
                      setSettings((s) => ({ ...s, sequence_length: Number(val) }))
                    }
                  >
                    <SelectTrigger id="seq_len" className="h-9 text-xs">
                      <SelectValue placeholder="Length" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 Digits (001)</SelectItem>
                      <SelectItem value="4">4 Digits (0001)</SelectItem>
                      <SelectItem value="5">5 Digits (00001)</SelectItem>
                      <SelectItem value="6">6 Digits (000001)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between pt-6">
                  <div>
                    <Label className="text-xs font-semibold block">Include Time Segment</Label>
                    <span className="text-[10px] text-muted-foreground">Adds -HHMM</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.include_time)}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, include_time: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                  />
                </div>
              </div>

              {/* Sample Ticket Preview Callout */}
              <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-medium text-muted-foreground">Generated Sample:</span>
                  <p className="font-mono text-sm font-bold tracking-wider text-primary mt-0.5">
                    {sampleTicket}
                  </p>
                </div>
                <div className="text-[10px] bg-primary/10 text-primary font-bold px-2 py-0.5 rounded">
                  Atomic Server Lock
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 3. Header, Footer & Field Visibility */}
          <Card className="border shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Header & Footer Messages</CardTitle>
              <CardDescription className="text-xs">
                Custom marketing notes, return terms, and receipt notices
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="receipt_header" className="text-xs font-semibold">
                  Header Subtitle / Tagline
                </Label>
                <Input
                  id="receipt_header"
                  value={settings.receipt_header || ""}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, receipt_header: e.target.value }))
                  }
                  placeholder="e.g. Quality Electronics & Accessories"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="receipt_footer" className="text-xs font-semibold">
                  Footer Notice / Terms
                </Label>
                <Textarea
                  id="receipt_footer"
                  value={settings.receipt_footer || ""}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, receipt_footer: e.target.value }))
                  }
                  placeholder="e.g. Thank you for your business! Goods once sold cannot be returned."
                  className="text-xs min-h-[70px]"
                />
              </div>

              <div className="pt-2 border-t space-y-3">
                <Label className="text-xs font-bold block uppercase text-muted-foreground">
                  Receipt Field Toggles
                </Label>

                <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.show_pin)}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, show_pin: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 rounded text-primary"
                    />
                    <span>Show Business PIN / Tax Number</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.show_cashier)}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, show_cashier: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 rounded text-primary"
                    />
                    <span>Show Cashier Name</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.show_customer)}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, show_customer: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 rounded text-primary"
                    />
                    <span>Show Customer Name</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.show_barcode)}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, show_barcode: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 rounded text-primary"
                    />
                    <span>Show Barcode Stub</span>
                  </label>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Panel: Interactive Live Receipt Preview (5 cols) */}
        <div className="lg:col-span-5">
          <div className="sticky top-20 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Live Receipt Preview ({settings.paper_size})
              </span>
              <span className="text-[10px] text-muted-foreground font-mono">
                Updates in Real-time
              </span>
            </div>

            {/* Live Rendered Thermal Receipt Mock */}
            <div className="rounded-xl border bg-muted/40 p-4 sm:p-5 flex justify-center shadow-xs">
              <div
                className={`w-full bg-white text-zinc-950 p-4 sm:p-5 rounded-xl border border-zinc-200 shadow-sm font-mono select-none ${previewWidthClass}`}
              >
                {/* Header */}
                <div className="text-center pb-2.5 border-b border-dashed border-zinc-300">
                  <h3 className="text-sm font-black uppercase text-zinc-900 tracking-tight">
                    {company?.name || "Quantum POS Store"}
                  </h3>
                  <p className="text-[10px] font-semibold text-zinc-700">
                    {branch?.name || "Main Branch"}
                  </p>
                  {settings.show_pin && (
                    <p className="text-[9px] text-zinc-500">
                      KRA PIN: {company?.pin_number || "P051234567Z"}
                    </p>
                  )}
                  {company?.address && (
                    <p className="text-[9px] text-zinc-500 mt-0.5">
                      {company.address}
                    </p>
                  )}
                  {settings.receipt_header && (
                    <p className="text-[9px] italic text-zinc-600 mt-1">
                      {settings.receipt_header}
                    </p>
                  )}
                </div>

                {/* Ticket Details */}
                <div className="py-2 border-b border-dashed border-zinc-300 space-y-0.5 text-[10px]">
                  <div className="flex justify-between font-bold text-zinc-900">
                    <span>TICKET / REF:</span>
                    <span className="font-extrabold text-zinc-950 tracking-wider">
                      {sampleTicket}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>Date:</span>
                    <span>{now.toLocaleDateString()} {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  {settings.show_cashier && (
                    <div className="flex justify-between text-zinc-600">
                      <span>Cashier:</span>
                      <span>Baraka (Staff)</span>
                    </div>
                  )}
                  {settings.show_customer && (
                    <div className="flex justify-between text-zinc-600">
                      <span>Customer:</span>
                      <span>Walk-in Customer</span>
                    </div>
                  )}
                </div>

                {/* Items */}
                <div className="py-2 border-b border-dashed border-zinc-300 text-[10px]">
                  <div className="flex justify-between font-bold text-[9px] uppercase text-zinc-500 pb-1">
                    <span className="w-1/2">Item</span>
                    <span className="w-1/6 text-center">Qty</span>
                    <span className="w-1/3 text-right">Total</span>
                  </div>
                  <div className="divide-y divide-zinc-100">
                    <div className="py-1">
                      <div className="flex justify-between">
                        <span className="w-1/2 font-semibold text-zinc-900 truncate">Wireless Headphones</span>
                        <span className="w-1/6 text-center text-zinc-600">x1</span>
                        <span className="w-1/3 text-right font-bold text-zinc-900">KES 5,200</span>
                      </div>
                      <div className="text-[9px] text-zinc-400">@KES 5,200</div>
                    </div>
                    <div className="py-1">
                      <div className="flex justify-between">
                        <span className="w-1/2 font-semibold text-zinc-900 truncate">USB-C Cable 2M</span>
                        <span className="w-1/6 text-center text-zinc-600">x2</span>
                        <span className="w-1/3 text-right font-bold text-zinc-900">KES 1,200</span>
                      </div>
                      <div className="text-[9px] text-zinc-400">@KES 600</div>
                    </div>
                  </div>
                </div>

                {/* Totals */}
                <div className="py-2 border-b border-dashed border-zinc-300 space-y-1 text-[10px]">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span>KES 6,400.00</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>VAT / Tax (16%)</span>
                    <span>KES 1,024.00</span>
                  </div>
                  <div className="flex justify-between text-xs font-black text-zinc-950 pt-1 border-t border-zinc-200">
                    <span>TOTAL AMOUNT</span>
                    <span>KES 7,424.00</span>
                  </div>
                </div>

                {/* Payment */}
                <div className="py-2 border-b border-dashed border-zinc-300 space-y-0.5 text-[10px]">
                  <div className="flex justify-between text-zinc-700 font-semibold">
                    <span>Payment Method</span>
                    <span className="uppercase font-bold">M-PESA</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>M-PESA Ref</span>
                    <span className="font-mono">QK9827361</span>
                  </div>
                </div>

                {/* Footer */}
                <div className="pt-2.5 text-center text-[9px] text-zinc-500 space-y-1">
                  <p className="font-medium text-zinc-700">
                    {settings.receipt_footer || "Thank you for shopping with us!"}
                  </p>
                  <p className="text-[8px] text-zinc-400">
                    Verified POS Ticket • {sampleTicket}
                  </p>

                  {/* Barcode Stub */}
                  {settings.show_barcode && (
                    <div className="pt-1.5 flex flex-col items-center justify-center">
                      <div className="font-mono text-xs tracking-[5px] text-zinc-800 font-bold">
                        ||| | |||| | ||||| || | |||
                      </div>
                      <span className="text-[8px] text-zinc-400 mt-0.5">
                        {sampleTicket}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
