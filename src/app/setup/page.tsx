"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import toast from "react-hot-toast"
import {
  Check,
  ChevronLeft,
  Droplets,
  Loader2,
  Shirt,
  ShoppingCart,
  Sparkles,
  Store,
  UtensilsCrossed,
  Wine,
  Wrench,
} from "lucide-react"
import { AuthBrand } from "@/components/auth/auth-brand"
import { ShowcasePanel } from "@/components/auth/showcase-panel"
import { cn } from "@/lib/utils"
import { resolveClientErrorMessage } from "@/lib/user-messages"

const BUSINESS_TYPES = [
  { id: "supermarket", title: "Supermarket", subtitle: "Retail & grocery", icon: ShoppingCart },
  { id: "retail", title: "Retail", subtitle: "Shops & stores", icon: Store },
  { id: "restaurant", title: "Restaurant", subtitle: "Cafés & eateries", icon: UtensilsCrossed },
  { id: "bar_club", title: "Bar & Club", subtitle: "Nightlife venues", icon: Wine },
  { id: "laundry", title: "Laundry", subtitle: "Laundry & dry cleaning", icon: Shirt },
  { id: "spa", title: "Spa", subtitle: "Beauty & wellness", icon: Sparkles },
  { id: "garage", title: "Garage", subtitle: "Vehicle repair & servicing", icon: Wrench },
  { id: "carwash", title: "Carwash", subtitle: "Car washing & detailing", icon: Droplets },
]

export default function SetupPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(true)
  const [hasOwner, setHasOwner] = useState(false)
  const [step, setStep] = useState(1)
  const [businessType, setBusinessType] = useState("")
  const [formData, setFormData] = useState({
    company_name: "",
    phone: "",
    company_email: "",
    address: "",
    city: "",
    currency: "KES",
    admin_name: "",
    admin_email: "",
    password: "",
    confirm_password: "",
  })

  useEffect(() => {
    async function checkSetup() {
      try {
        const res = await fetch("/api/setup")
        const data = await res.json()
        if (data.hasOwner) setHasOwner(true)
      } catch { /* ignore */ }
      setChecking(false)
    }
    checkSetup()
  }, [])

  const validateStepOne = (): boolean => {
    if (!formData.company_name.trim()) {
      toast.error("Business name is required")
      return false
    }
    return true
  }

  const validateStepTwo = (): boolean => {
    if (!formData.admin_name.trim()) {
      toast.error("Your name is required")
      return false
    }
    if (!formData.admin_email.trim()) {
      toast.error("Email is required")
      return false
    }
    if (formData.password.length < 6) {
      toast.error("Password must be at least 6 characters")
      return false
    }
    if (formData.password !== formData.confirm_password) {
      toast.error("Passwords do not match")
      return false
    }
    return true
  }

  const handleSubmit = async () => {
    if (!validateStepOne() || !validateStepTwo()) return
    if (!businessType) {
      toast.error("Please select your business type")
      return
    }

    setLoading(true)

    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_name: formData.company_name.trim(),
          phone: formData.phone.trim(),
          email: formData.company_email.trim(),
          address: formData.address.trim(),
          city: formData.city.trim(),
          currency: formData.currency,
          admin_name: formData.admin_name.trim(),
          admin_email: formData.admin_email.trim().toLowerCase(),
          admin_password: formData.password,
          business_type: businessType,
        }),
      })

      const result = await res.json()

      if (!res.ok) {
        throw new Error(result.error || "Setup failed")
      }

      toast.success("Business created! You can now log in.")
      router.push("/login")
    } catch (error) {
      toast.error(resolveClientErrorMessage(error, "SIGNUP_FAILED"))
    } finally {
      setLoading(false)
    }
  }

  const stepIndicators = (
    <div className="mb-6 flex items-center gap-3">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn(
              "h-1.5 w-7 rounded-full transition-colors",
              n <= step ? "bg-foreground" : "bg-muted"
            )}
          />
        ))}
      </div>
      <span className="text-xs font-medium text-muted-foreground">
        Step {step} of 3
      </span>
    </div>
  )

  const checkingScreen = (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  )

  const hasOwnerScreen = (
    <div className="flex min-h-screen bg-background">
      <div className="grid min-h-screen w-full grid-cols-1 lg:grid-cols-2">
        <div className="flex flex-col items-center justify-center px-6 py-10">
          <Card className="w-full max-w-md">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl">Setup Complete</CardTitle>
              <CardDescription>
                An admin account already exists. Please log in.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                className="w-full h-12 rounded-xl bg-foreground text-background hover:opacity-90 text-[15px] font-semibold shadow-none border-0"
                onClick={() => router.push("/login")}
              >
                Go to Login
              </Button>
              <div className="mt-4 text-center text-xs text-muted-foreground">
                Looking to register a new store?{" "}
                <button
                  type="button"
                  onClick={() => router.push("/signup")}
                  className="font-semibold text-foreground underline-offset-4 hover:underline cursor-pointer"
                >
                  Create store account
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
        <ShowcasePanel variant="setup" />
      </div>
    </div>
  )

  if (checking) return checkingScreen
  if (hasOwner) return hasOwnerScreen

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-background lg:grid-cols-2">
      {/* ==================== LEFT: WIZARD PANEL ==================== */}
      <div className="relative flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-[440px]">
          <AuthBrand className="mb-8" />

          {step === 1 && (
            <div>
              {stepIndicators}
              <h1 className="text-[30px] font-bold leading-tight tracking-tight">
                Tell us about your business
              </h1>
              <p className="mt-1.5 text-[15px] text-muted-foreground">
                A few details to set up your store.
              </p>

              <div className="mt-7 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="company_name" className="text-[13px] font-medium">
                    Business Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="company_name"
                    placeholder="e.g. Nakuru Supermart"
                    value={formData.company_name}
                    onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                    className="h-12 rounded-xl text-[15px]"
                    autoFocus
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="phone" className="text-[13px] font-medium">
                      Phone
                    </Label>
                    <Input
                      id="phone"
                      placeholder="+254 700 000 000"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="h-12 rounded-xl text-[15px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="company_email" className="text-[13px] font-medium">
                      Email
                    </Label>
                    <Input
                      id="company_email"
                      type="email"
                      placeholder="info@shop.com"
                      value={formData.company_email}
                      onChange={(e) => setFormData({ ...formData, company_email: e.target.value })}
                      className="h-12 rounded-xl text-[15px]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="address" className="text-[13px] font-medium">
                      Address
                    </Label>
                    <Input
                      id="address"
                      placeholder="Street address"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="h-12 rounded-xl text-[15px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="city" className="text-[13px] font-medium">
                      City
                    </Label>
                    <Input
                      id="city"
                      placeholder="Nairobi"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="h-12 rounded-xl text-[15px]"
                    />
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={() => {
                    if (validateStepOne()) setStep(2)
                  }}
                  className="mt-2 w-full h-12 rounded-xl bg-foreground text-background hover:opacity-90 text-[15px] font-semibold shadow-none border-0 cursor-pointer"
                >
                  Continue
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              {stepIndicators}
              <h1 className="text-[30px] font-bold leading-tight tracking-tight">
                Create your admin account
              </h1>
              <p className="mt-1.5 text-[15px] text-muted-foreground">
                This account will own the store and manage staff.
              </p>

              <div className="mt-7 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="admin_name" className="text-[13px] font-medium">
                    Your Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="admin_name"
                    placeholder="John Doe"
                    value={formData.admin_name}
                    onChange={(e) => setFormData({ ...formData, admin_name: e.target.value })}
                    className="h-12 rounded-xl text-[15px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin_email" className="text-[13px] font-medium">
                    Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="admin_email"
                    type="email"
                    placeholder="admin@example.com"
                    value={formData.admin_email}
                    onChange={(e) => setFormData({ ...formData, admin_email: e.target.value })}
                    className="h-12 rounded-xl text-[15px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="password" className="text-[13px] font-medium">
                      Password <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      placeholder="Min 6 characters"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="h-12 rounded-xl text-[15px]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="confirm_password" className="text-[13px] font-medium">
                      Confirm <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="confirm_password"
                      type="password"
                      placeholder="Re-enter"
                      value={formData.confirm_password}
                      onChange={(e) => setFormData({ ...formData, confirm_password: e.target.value })}
                      className="h-12 rounded-xl text-[15px]"
                    />
                  </div>
                </div>

                <div className="mt-2 flex gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep(1)}
                    className="h-12 rounded-xl px-5 text-[15px] font-semibold cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      if (validateStepTwo()) setStep(3)
                    }}
                    className="flex-1 h-12 rounded-xl bg-foreground text-background hover:opacity-90 text-[15px] font-semibold shadow-none border-0 cursor-pointer"
                  >
                    Continue
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <div className="mb-4 flex items-center gap-3">
                <div className="flex gap-1.5" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={cn(
                        "h-1.5 w-7 rounded-full transition-colors",
                        n <= step ? "bg-foreground" : "bg-muted"
                      )}
                    />
                  ))}
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  Step {step} of 3
                </span>
              </div>
              <div className="text-center">
                <h1 className="text-[22px] font-bold leading-tight tracking-tight">
                  What type of business do you run?
                </h1>
                <p className="mt-1.5 text-[14px] text-muted-foreground">
                  We&apos;ll tailor your dashboard and receipt templates.
                </p>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {BUSINESS_TYPES.map((type) => {
                  const Icon = type.icon
                  const selected = businessType === type.id
                  return (
                    <button
                      key={type.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setBusinessType(type.id)}
                      className={cn(
                        "relative flex flex-col items-center gap-1.5 rounded-2xl border-2 px-2 py-4 text-center transition-all cursor-pointer",
                        selected
                          ? "border-foreground shadow-[0_10px_28px_rgba(15,23,42,0.14)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.5)]"
                          : "border-border hover:border-foreground/40 hover:bg-muted/60"
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-9 w-9 place-items-center rounded-xl transition-colors",
                          selected
                            ? "bg-foreground text-background"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="text-[14px] font-semibold leading-tight">
                        {type.title}
                      </span>
                      <span className="-mt-0.5 text-[11.5px] leading-tight text-muted-foreground">
                        {type.subtitle}
                      </span>
                      {selected && (
                        <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-foreground text-background shadow-md">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="mt-5 flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(2)}
                  className="h-12 rounded-xl px-6 text-[15px] font-semibold cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
                <Button
                  type="button"
                  disabled={loading}
                  onClick={handleSubmit}
                  className="flex-1 h-12 rounded-xl bg-foreground text-background hover:opacity-90 text-[15px] font-semibold shadow-none border-0 cursor-pointer"
                >
                  {loading ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating...
                    </span>
                  ) : (
                    "Complete Registration"
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================== RIGHT: SHOWCASE PANEL ==================== */}
      <ShowcasePanel variant="setup" />
    </div>
  )
}
