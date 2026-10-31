"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { CURRENCY, TAX_RATE } from "@/lib/constants"
import {
  Building2,
  Save,
  Loader2,
  Receipt,
  Globe,
  Smartphone,
  ArrowRight,
  Palette,
} from "lucide-react"
import { ThemeSegmented } from "@/components/theme/theme-toggle"
import Link from "next/link"
import toast from "react-hot-toast"

interface CompanyFormData {
  name: string
  registration_number: string
  pin_number: string
  phone: string
  email: string
  address: string
  city: string
  currency: string
  tax_rate: string
  receipt_header: string
  receipt_footer: string
}

const initialFormData: CompanyFormData = {
  name: "",
  registration_number: "",
  pin_number: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  currency: CURRENCY,
  tax_rate: String(TAX_RATE),
  receipt_header: "",
  receipt_footer: "",
}

const CURRENCIES = [
  { value: "KES", label: "KES — Kenyan Shilling" },
  { value: "USD", label: "USD — US Dollar" },
  { value: "UGX", label: "UGX — Ugandan Shilling" },
  { value: "TZS", label: "TZS — Tanzanian Shilling" },
]

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    Boolean(error.message && /schema cache|column .* does not exist/i.test(error.message))
  )
}

export default function SettingsPage() {
  const { company } = useAuth()
  const supabase = createClient()

  const [formData, setFormData] = useState<CompanyFormData>(initialFormData)
  const [companySettingsJson, setCompanySettingsJson] = useState<Record<string, unknown>>({})
  const [errors, setErrors] = useState<Partial<Record<keyof CompanyFormData, string>>>({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const fetchSettings = useCallback(async () => {
    if (!company) return
    setLoading(true)

    const { data, error } = await supabase
      .from("companies")
      .select("*")
      .eq("id", company.id)
      .single()

    if (error) {
      console.error("[Settings] Failed to load company settings:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to load settings")
    } else if (data) {
      const raw = data as Record<string, unknown>
      const settingsObj =
        raw.settings && typeof raw.settings === "object"
          ? (raw.settings as Record<string, unknown>)
          : {}
      setCompanySettingsJson(settingsObj)

      setFormData({
        name: String(raw.name || ""),
        registration_number: String(
          raw.registration_number || settingsObj.registration_number || ""
        ),
        pin_number: String(raw.pin_number || raw.tax_number || ""),
        phone: String(raw.phone || ""),
        email: String(raw.email || ""),
        address: String(raw.address || ""),
        city: String(raw.city || ""),
        currency: String(raw.currency || CURRENCY),
        tax_rate: String(raw.tax_rate ?? settingsObj.tax_rate ?? TAX_RATE),
        receipt_header: String(raw.receipt_header ?? settingsObj.receipt_header ?? ""),
        receipt_footer: String(raw.receipt_footer ?? settingsObj.receipt_footer ?? ""),
      })
    }

    setLoading(false)
  }, [company, supabase])

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof CompanyFormData, string>> = {}

    if (!formData.name.trim()) newErrors.name = "Company name is required"

    const taxRate = parseFloat(formData.tax_rate)
    if (isNaN(taxRate) || taxRate < 0 || taxRate > 100) {
      newErrors.tax_rate = "Tax rate must be between 0 and 100"
    }

    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Invalid email format"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSave = async () => {
    if (!validateForm() || !company || saving) return
    setSaving(true)

    try {
      const nowIso = new Date().toISOString()
      const parsedTaxRate = parseFloat(formData.tax_rate)
      const mergedSettings = {
        ...companySettingsJson,
        registration_number: formData.registration_number.trim() || null,
        tax_rate: parsedTaxRate,
        receipt_header: formData.receipt_header.trim(),
        receipt_footer: formData.receipt_footer.trim(),
      }

      const fullPayload = {
        name: formData.name.trim(),
        registration_number: formData.registration_number.trim() || null,
        pin_number: formData.pin_number.trim() || null,
        tax_number: formData.pin_number.trim() || null,
        phone: formData.phone.trim() || null,
        email: formData.email.trim() || null,
        address: formData.address.trim() || null,
        city: formData.city.trim() || null,
        currency: formData.currency,
        tax_rate: parsedTaxRate,
        receipt_header: formData.receipt_header.trim() || null,
        receipt_footer: formData.receipt_footer.trim() || null,
        settings: mergedSettings,
        updated_at: nowIso,
      }

      let { error } = await supabase
        .from("companies")
        .update(fullPayload)
        .eq("id", company.id)

      if (isMissingColumnError(error)) {
        const retry = await supabase
          .from("companies")
          .update({
            name: formData.name.trim(),
            tax_number: formData.pin_number.trim() || null,
            phone: formData.phone.trim() || null,
            email: formData.email.trim() || null,
            address: formData.address.trim() || null,
            city: formData.city.trim() || null,
            currency: formData.currency,
            settings: mergedSettings,
            updated_at: nowIso,
          })
          .eq("id", company.id)
        error = retry.error
      }

      if (error) {
        console.error("[Settings] Failed to save company settings:", {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        })
        throw error
      }

      setCompanySettingsJson(mergedSettings)
      toast.success("Settings saved successfully")
    } catch (error) {
      const msg =
        error && typeof error === "object" && "message" in error && typeof error.message === "string"
          ? error.message
          : "Failed to save settings"
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure your company and POS preferences
          </p>
        </div>
        <Button onClick={handleSave} disabled={saving} className="gap-2 shrink-0 self-start sm:self-auto">
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save Changes
        </Button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
      <div className="space-y-6">
      <Link href="/settings/payments">
        <Card className="hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer">
          <CardContent className="flex items-center gap-4 py-4">
            <div className="h-10 w-10 rounded-lg bg-green-100 text-green-600 flex items-center justify-center">
              <Smartphone className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium">Payment Settings</h3>
              <p className="text-sm text-muted-foreground">
                Configure M-Pesa, PayHero, and payment channels
              </p>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </CardContent>
        </Card>
      </Link>

      {/* Appearance & Theme Settings */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            <CardTitle className="text-base">Appearance & Theme</CardTitle>
          </div>
          <CardDescription>
            Choose your preferred theme mode. System mode automatically syncs with your device settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-muted/40 border">
            <div>
              <p className="text-sm font-medium">Theme Mode</p>
              <p className="text-xs text-muted-foreground">Select Light, Dark, or System preference</p>
            </div>
            <ThemeSegmented />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Company Information</CardTitle>
          </div>
          <CardDescription>
            Basic details about your business
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="company_name">
              Company Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="company_name"
              placeholder="Your company name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className={cn(errors.name && "border-destructive")}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="registration">Registration Number</Label>
              <Input
                id="registration"
                placeholder="e.g. PVT-2024-12345"
                value={formData.registration_number}
                onChange={(e) =>
                  setFormData({ ...formData, registration_number: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pin">KRA PIN Number</Label>
              <Input
                id="pin"
                placeholder="e.g. A123456789B"
                value={formData.pin_number}
                onChange={(e) =>
                  setFormData({ ...formData, pin_number: e.target.value })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                placeholder="+254 712 345 678"
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="info@company.co.ke"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                className={cn(errors.email && "border-destructive")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                placeholder="Nairobi"
                value={formData.city}
                onChange={(e) =>
                  setFormData({ ...formData, city: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                placeholder="Street address"
                value={formData.address}
                onChange={(e) =>
                  setFormData({ ...formData, address: e.target.value })
                }
              />
            </div>
          </div>
        </CardContent>
      </Card>
      </div>

      <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Currency & Tax</CardTitle>
          </div>
          <CardDescription>
            Set your default currency and tax rate
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="currency">Currency</Label>
              <select
                id="currency"
                value={formData.currency}
                onChange={(e) =>
                  setFormData({ ...formData, currency: e.target.value })
                }
                className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tax_rate">Default Tax Rate (%)</Label>
              <Input
                id="tax_rate"
                type="number"
                min="0"
                max="100"
                step="0.5"
                placeholder="16"
                value={formData.tax_rate}
                onChange={(e) =>
                  setFormData({ ...formData, tax_rate: e.target.value })
                }
                className={cn(errors.tax_rate && "border-destructive")}
              />
              {errors.tax_rate && (
                <p className="text-xs text-destructive">{errors.tax_rate}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-muted-foreground" />
              <CardTitle className="text-base">Receipt & Ticket Customization</CardTitle>
            </div>
            <Link href="/settings/receipt">
              <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                <span>Advanced Format & Preview</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
          <CardDescription>
            Customize the header, footer, paper dimensions (58mm/80mm/A4), and ticket numbering
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="receipt_header">Receipt Header</Label>
            <Textarea
              id="receipt_header"
              placeholder="e.g. Thank you for shopping at {company_name}!"
              value={formData.receipt_header}
              onChange={(e) =>
                setFormData({ ...formData, receipt_header: e.target.value })
              }
              rows={3}
            />
            <p className="text-xs text-muted-foreground">
              Text shown at the top of the receipt
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="receipt_footer">Receipt Footer</Label>
            <Textarea
              id="receipt_footer"
              placeholder="e.g. Returns accepted within 7 days with receipt. Call +254 700 000 000 for support."
              value={formData.receipt_footer}
              onChange={(e) =>
                setFormData({ ...formData, receipt_footer: e.target.value })
              }
              rows={3}
            />
            <p className="text-xs text-muted-foreground">
              Text shown at the bottom of the receipt
            </p>
          </div>
        </CardContent>
      </Card>
      </div>
      </div>

      <div className="flex justify-end pb-8">
        <Button onClick={handleSave} disabled={saving} size="lg" className="gap-2">
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save Changes
        </Button>
      </div>
    </div>
  )
}
