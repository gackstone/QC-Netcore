"use client"

import React, { useState, useEffect, useId, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  BUSINESS_SECTORS,
  KENYAN_COUNTIES,
  PRICING_PLANS,
  BusinessSector,
  PricingPlan,
} from "@/config/business-catalog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { resolveClientErrorMessage } from "@/lib/user-messages"
import toast from "react-hot-toast"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Boxes,
  Briefcase,
  Cake,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Hammer,
  HeartPulse,
  Layers,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Sprout,
  Store,
  User,
  UtensilsCrossed,
} from "lucide-react"

// Icon resolver helper
function renderSectorIcon(iconName: string, className = "h-5 w-5") {
  switch (iconName) {
    case "ShoppingCart":
      return <ShoppingCart className={className} />
    case "UtensilsCrossed":
      return <UtensilsCrossed className={className} />
    case "HeartPulse":
      return <HeartPulse className={className} />
    case "Smartphone":
      return <Smartphone className={className} />
    case "Hammer":
      return <Hammer className={className} />
    case "Car":
      return <Car className={className} />
    case "Sprout":
      return <Sprout className={className} />
    case "Shirt":
      return <Shirt className={className} />
    case "Briefcase":
      return <Briefcase className={className} />
    case "Cake":
      return <Cake className={className} />
    case "BookOpen":
      return <BookOpen className={className} />
    case "Boxes":
      return <Boxes className={className} />
    case "Globe":
      return <Globe className={className} />
    default:
      return <Layers className={className} />
  }
}

export function BusinessOnboardingWizard() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1)
  const [csrfToken, setCsrfToken] = useState("")

  // Form State
  // Step 1: Sector & Niches
  const [selectedSector, setSelectedSector] = useState<BusinessSector>(BUSINESS_SECTORS[0])
  const [selectedNiches, setSelectedNiches] = useState<string[]>([])
  const [customNiche, setCustomNiche] = useState("")

  // Step 2: Store Details
  const [storeName, setStoreName] = useState("")
  const [county, setCounty] = useState<string>("Nairobi")
  const [town, setTown] = useState("")
  const [branchCountBand, setBranchCountBand] = useState("1")

  // Step 3: Owner Account
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Step 4: Plan & Billing
  const [selectedPlan, setSelectedPlan] = useState<PricingPlan>(
    PRICING_PLANS.find((p) => p.id === "standard") || PRICING_PLANS[0]
  )
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">("monthly")

  // Step 5: Submission & Provisioning
  const [submitting, setSubmitting] = useState(false)
  const [provisionProgress, setProvisionProgress] = useState(0)
  const [statusMessage, setStatusMessage] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // Fetch CSRF
  useEffect(() => {
    fetch("/api/auth/csrf", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.csrfToken) setCsrfToken(data.csrfToken)
      })
      .catch(() => {})
  }, [])

  // Toggle niche pill selection
  const handleToggleNiche = (niche: string) => {
    setSelectedNiches((prev) =>
      prev.includes(niche) ? prev.filter((n) => n !== niche) : [...prev, niche]
    )
  }

  // Validate Step 1
  const validateStep1 = () => {
    setFormError(null)
    if (!selectedSector) {
      setFormError("Please select your business sector.")
      return false
    }
    return true
  }

  // Validate Step 2
  const validateStep2 = () => {
    setFormError(null)
    const errs: Record<string, string> = {}
    if (!storeName.trim() || storeName.trim().length < 2) {
      errs.storeName = "Business name must be at least 2 characters"
    }
    if (!county) {
      errs.county = "Please select a county"
    }
    if (!town.trim()) {
      errs.town = "Please enter your town or area"
    }
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) {
      setFormError("Please complete all required store details.")
      return false
    }
    return true
  }

  // Validate Step 3
  const validateStep3 = () => {
    setFormError(null)
    const errs: Record<string, string> = {}
    if (!fullName.trim() || fullName.trim().length < 2) {
      errs.fullName = "Full name must be at least 2 characters"
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "Please enter a valid email address"
    }
    const cleanP = phone.replace(/[\s\-()]/g, "")
    if (!cleanP || cleanP.length < 9) {
      errs.phone = "Please enter a valid Kenyan phone number (e.g. 0712345678 or +254...)"
    }
    if (password.length < 8) {
      errs.password = "Password must be at least 8 characters"
    } else if (!/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      errs.password = "Password must include an uppercase letter and a number"
    }
    if (password !== confirmPassword) {
      errs.confirmPassword = "Passwords do not match"
    }
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) {
      setFormError("Please correct the highlighted fields before proceeding.")
      return false
    }
    return true
  }

  // Advance steps
  const handleNext = () => {
    if (step === 1 && validateStep1()) setStep(2)
    else if (step === 2 && validateStep2()) setStep(3)
    else if (step === 3 && validateStep3()) setStep(4)
    else if (step === 4) handleFinalSubmit()
  }

  const handleBack = () => {
    if (step > 1 && step < 5) {
      setFormError(null)
      setStep((prev) => (prev - 1) as any)
    }
  }

  // Final Submission to /api/auth/signup
  const handleFinalSubmit = async () => {
    setStep(5)
    setSubmitting(true)
    setFormError(null)
    setProvisionProgress(15)
    setStatusMessage("Creating secure merchant tenant...")

    try {
      // Progress simulation
      const t1 = setTimeout(() => {
        setProvisionProgress(40)
        setStatusMessage(`Configuring ${selectedSector.name} categories...`)
      }, 700)
      const t2 = setTimeout(() => {
        setProvisionProgress(70)
        setStatusMessage("Setting up 30-day free trial & branch workspace...")
      }, 1500)

      const payload = {
        storeName: storeName.trim(),
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
        confirmPassword,
        csrfToken,
        businessSector: selectedSector.name,
        businessType: selectedNiches.join(", ") || selectedSector.shortLabel,
        businessNiches: selectedNiches,
        county,
        town: town.trim(),
        branchCountBand,
        plan: selectedPlan.id,
        billingInterval,
      }

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      clearTimeout(t1)
      clearTimeout(t2)
      const result = await res.json()

      if (!res.ok || !result.success) {
        throw new Error(result.message || "Unable to set up your store account.")
      }

      setProvisionProgress(100)
      setStatusMessage("Store ready! Opening your dashboard...")
      toast.success("Welcome to QC POS! Your store is ready.")

      setTimeout(() => {
        router.push("/dashboard")
      }, 600)
    } catch (err: any) {
      setSubmitting(false)
      setStep(4)
      const friendly = resolveClientErrorMessage(err, "SIGNUP_FAILED")
      setFormError(friendly)
      toast.error(friendly)
    }
  }

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 sm:py-12">
      {/* Top Header */}
      <div className="mb-8 text-center sm:text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold tracking-wide uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            30-Day Free Trial
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Set up your business POS
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Get started in under 2 minutes. Free 30-day access with full Kenyan POS features.
          </p>
        </div>
        <div className="text-xs text-muted-foreground sm:text-right">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Sign In
          </Link>
        </div>
      </div>

      {/* Progress Steps Indicator */}
      {step < 5 && (
        <div className="mb-8" aria-label="Onboarding Progress">
          <div className="grid grid-cols-4 gap-2 sm:gap-4">
            {[
              { num: 1, label: "Business Type" },
              { num: 2, label: "Store Info" },
              { num: 3, label: "Owner Account" },
              { num: 4, label: "Plan & Trial" },
            ].map((s) => (
              <div key={s.num} className="flex flex-col gap-1.5">
                <div
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    step >= s.num ? "bg-primary" : "bg-muted"
                  )}
                />
                <span
                  className={cn(
                    "text-[11px] sm:text-xs font-medium truncate",
                    step === s.num
                      ? "text-primary font-bold"
                      : step > s.num
                      ? "text-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  <span className="hidden sm:inline">Step {s.num}: </span>
                  {s.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Global Error Banner */}
      {formError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive animate-in fade-in"
        >
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      {/* ================= STEP 1: BUSINESS SECTOR & TYPE ================= */}
      {step === 1 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div>
            <h2 className="text-lg font-bold text-foreground">Select your business sector</h2>
            <p className="text-sm text-muted-foreground">
              We tailor your default categories, units, and POS layout based on your business type.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {BUSINESS_SECTORS.map((sector) => {
              const isSelected = selectedSector.id === sector.id
              return (
                <button
                  type="button"
                  key={sector.id}
                  onClick={() => {
                    setSelectedSector(sector)
                    setSelectedNiches([])
                  }}
                  className={cn(
                    "flex flex-col text-left p-4 rounded-xl border transition-all cursor-pointer relative",
                    isSelected
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-sm"
                      : "border-border/70 hover:border-border hover:bg-muted/40"
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-2">
                    <div
                      className={cn(
                        "p-2 rounded-lg",
                        isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                      )}
                    >
                      {renderSectorIcon(sector.icon)}
                    </div>
                    {isSelected && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <h3 className="font-semibold text-sm text-foreground">{sector.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                    {sector.description}
                  </p>
                </button>
              )
            })}
          </div>

          {/* Sub-niches selection */}
          {selectedSector && (
            <div className="p-4 sm:p-5 rounded-xl border border-border/80 bg-muted/20 space-y-3">
              <Label className="text-xs font-semibold text-foreground uppercase tracking-wider">
                What best describes your business niche? (Optional)
              </Label>
              <div className="flex flex-wrap gap-2">
                {selectedSector.niches.map((niche) => {
                  const isChecked = selectedNiches.includes(niche)
                  return (
                    <button
                      type="button"
                      key={niche}
                      onClick={() => handleToggleNiche(niche)}
                      className={cn(
                        "text-xs px-3 py-1.5 rounded-full border transition-colors cursor-pointer",
                        isChecked
                          ? "bg-primary text-primary-foreground border-primary font-semibold"
                          : "bg-background border-border hover:border-primary/50 text-foreground"
                      )}
                    >
                      {isChecked ? `✓ ${niche}` : `+ ${niche}`}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= STEP 2: STORE LOCATION & DETAILS ================= */}
      {step === 2 && (
        <div className="space-y-6 max-w-xl mx-auto animate-in fade-in duration-200">
          <div>
            <h2 className="text-lg font-bold text-foreground">Tell us about your store</h2>
            <p className="text-sm text-muted-foreground">
              These details appear on your printed customer receipts and reports.
            </p>
          </div>

          <div className="space-y-4">
            {/* Store Name */}
            <div className="space-y-1.5">
              <Label htmlFor="store-name" className="text-xs font-semibold">
                Store / Business Name <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Store className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="store-name"
                  type="text"
                  placeholder="e.g. Westlands Mini-Mart"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className={cn("h-11 pl-10 rounded-xl", fieldErrors.storeName && "border-destructive")}
                />
              </div>
              {fieldErrors.storeName && (
                <p className="text-xs text-destructive">{fieldErrors.storeName}</p>
              )}
            </div>

            {/* County */}
            <div className="space-y-1.5">
              <Label htmlFor="county-select" className="text-xs font-semibold">
                County in Kenya <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <select
                  id="county-select"
                  value={county}
                  onChange={(e) => setCounty(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
                >
                  {KENYAN_COUNTIES.map((c) => (
                    <option key={c} value={c}>
                      {c} County
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Town / Area */}
            <div className="space-y-1.5">
              <Label htmlFor="town-input" className="text-xs font-semibold">
                Town / Commercial Area <span className="text-destructive">*</span>
              </Label>
              <Input
                id="town-input"
                type="text"
                placeholder="e.g. CBD, Kimathi Street, or Rongai"
                value={town}
                onChange={(e) => setTown(e.target.value)}
                className={cn("h-11 rounded-xl", fieldErrors.town && "border-destructive")}
              />
              {fieldErrors.town && (
                <p className="text-xs text-destructive">{fieldErrors.town}</p>
              )}
            </div>

            {/* Number of Branches */}
            <div className="space-y-1.5 pt-2">
              <Label className="text-xs font-semibold">How many branches do you operate?</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "1", label: "1 Store" },
                  { id: "2-3", label: "2 - 3 Stores" },
                  { id: "4-10", label: "4 - 10 Stores" },
                  { id: "10+", label: "10+ Chain" },
                ].map((band) => (
                  <button
                    type="button"
                    key={band.id}
                    onClick={() => setBranchCountBand(band.id)}
                    className={cn(
                      "h-10 text-xs font-medium rounded-xl border transition-all cursor-pointer",
                      branchCountBand === band.id
                        ? "border-primary bg-primary text-primary-foreground font-semibold"
                        : "border-border hover:bg-muted text-foreground"
                    )}
                  >
                    {band.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= STEP 3: OWNER CREDENTIALS ================= */}
      {step === 3 && (
        <div className="space-y-6 max-w-xl mx-auto animate-in fade-in duration-200">
          <div>
            <h2 className="text-lg font-bold text-foreground">Create your owner login</h2>
            <p className="text-sm text-muted-foreground">
              You will use this email and password to log in and manage your store.
            </p>
          </div>

          <div className="space-y-4">
            {/* Full Name */}
            <div className="space-y-1.5">
              <Label htmlFor="owner-name" className="text-xs font-semibold">
                Owner Full Name <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="owner-name"
                  type="text"
                  placeholder="e.g. David Mwangi"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={cn("h-11 pl-10 rounded-xl", fieldErrors.fullName && "border-destructive")}
                />
              </div>
              {fieldErrors.fullName && (
                <p className="text-xs text-destructive">{fieldErrors.fullName}</p>
              )}
            </div>

            {/* Email Address */}
            <div className="space-y-1.5">
              <Label htmlFor="owner-email" className="text-xs font-semibold">
                Business Email Address <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="owner-email"
                  type="email"
                  placeholder="e.g. mwangi@mybusiness.co.ke"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={cn("h-11 pl-10 rounded-xl", fieldErrors.email && "border-destructive")}
                />
              </div>
              {fieldErrors.email && (
                <p className="text-xs text-destructive">{fieldErrors.email}</p>
              )}
            </div>

            {/* Mobile Phone */}
            <div className="space-y-1.5">
              <Label htmlFor="owner-phone" className="text-xs font-semibold">
                M-Pesa / Phone Number <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="owner-phone"
                  type="tel"
                  placeholder="0712 345 678 or +254..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={cn("h-11 pl-10 rounded-xl", fieldErrors.phone && "border-destructive")}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">Used for M-Pesa STK receipts & alerts.</p>
              {fieldErrors.phone && (
                <p className="text-xs text-destructive">{fieldErrors.phone}</p>
              )}
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <Label htmlFor="owner-pass" className="text-xs font-semibold">
                Password <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="owner-pass"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={cn("h-11 pl-10 pr-10 rounded-xl", fieldErrors.password && "border-destructive")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-1"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">Minimum 8 characters with uppercase and number.</p>
              {fieldErrors.password && (
                <p className="text-xs text-destructive">{fieldErrors.password}</p>
              )}
            </div>

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <Label htmlFor="confirm-pass" className="text-xs font-semibold">
                Confirm Password <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirm-pass"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={cn("h-11 pl-10 pr-10 rounded-xl", fieldErrors.confirmPassword && "border-destructive")}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-1"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-xs text-destructive">{fieldErrors.confirmPassword}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= STEP 4: PLAN & TRIAL ================= */}
      {step === 4 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="text-center max-w-xl mx-auto">
            <h2 className="text-xl font-bold text-foreground">Select your QC POS plan</h2>
            <p className="text-sm text-muted-foreground mt-1">
              All plans start with a full 30-day risk-free trial. No payment required today.
            </p>

            {/* Interval Toggle */}
            <div className="mt-4 inline-flex items-center p-1 rounded-xl bg-muted border border-border/60">
              <button
                type="button"
                onClick={() => setBillingInterval("monthly")}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                  billingInterval === "monthly"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setBillingInterval("annual")}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5",
                  billingInterval === "annual"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span>Annual Billing</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold">
                  2 Months Free
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PRICING_PLANS.filter((p) => p.id !== "enterprise").map((plan) => {
              const isSelected = selectedPlan.id === plan.id
              const price =
                billingInterval === "annual"
                  ? Math.round(plan.annualPriceKES / 12)
                  : plan.monthlyPriceKES

              return (
                <div
                  key={plan.id}
                  onClick={() => setSelectedPlan(plan)}
                  className={cn(
                    "flex flex-col rounded-2xl border p-5 transition-all cursor-pointer relative",
                    isSelected
                      ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-md"
                      : "border-border hover:border-border/80 bg-card hover:bg-muted/30"
                  )}
                >
                  {plan.popular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold tracking-wide uppercase shadow-xs">
                      Most Popular
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-base text-foreground">{plan.name}</h3>
                    <div
                      className={cn(
                        "h-5 w-5 rounded-full border flex items-center justify-center",
                        isSelected ? "border-primary bg-primary text-primary-foreground" : "border-muted"
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground min-h-[32px]">{plan.description}</p>

                  <div className="my-4 pt-3 border-t border-border/60">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-extrabold text-foreground">
                        KES {price.toLocaleString()}
                      </span>
                      <span className="text-xs text-muted-foreground">/ month</span>
                    </div>
                    {billingInterval === "annual" && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Billed annually (KES {plan.annualPriceKES.toLocaleString()} / yr)
                      </p>
                    )}
                  </div>

                  <ul className="space-y-2 text-xs text-muted-foreground flex-1 mb-4">
                    {plan.features.map((f, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-3 border-t border-border/40 text-[11px] text-muted-foreground flex justify-between">
                    <span>{plan.limits.branches}</span>
                    <span>{plan.limits.users}</span>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Trial Guarantee Callout */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs flex items-center gap-3 text-emerald-800 dark:text-emerald-200">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">30 Days Full Access Free Guarantee</p>
              <p className="text-emerald-700 dark:text-emerald-300">
                You can try all features completely free for 30 days. No credit card or upfront M-Pesa prompt required.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ================= STEP 5: CREATING & PROVISIONING ================= */}
      {step === 5 && (
        <div className="py-12 px-4 max-w-md mx-auto text-center space-y-6 animate-in fade-in">
          <div className="relative mx-auto h-20 w-20 flex items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20 shadow-lg">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
          </div>

          <div>
            <h2 className="text-xl font-bold text-foreground">Setting up your store POS</h2>
            <p className="text-sm text-muted-foreground mt-1 min-h-[20px]">{statusMessage}</p>
          </div>

          <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
            <div
              className="bg-primary h-2 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${provisionProgress}%` }}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Please wait a moment while we configure your inventory catalog and workspace...
          </p>
        </div>
      )}

      {/* Bottom Navigation Buttons */}
      {step < 5 && (
        <div className="mt-8 pt-5 border-t border-border flex items-center justify-between gap-3">
          {step > 1 ? (
            <Button
              type="button"
              variant="outline"
              onClick={handleBack}
              disabled={submitting}
              className="h-11 px-5 rounded-xl cursor-pointer"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          ) : (
            <div />
          )}

          <Button
            type="button"
            onClick={handleNext}
            disabled={submitting}
            className="h-11 px-6 rounded-xl font-semibold bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm"
          >
            {step === 4 ? (
              <span className="inline-flex items-center gap-2">
                <span>Start Free Trial</span>
                <Sparkles className="h-4 w-4" />
              </span>
            ) : (
              <span className="inline-flex items-center gap-2">
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </span>
            )}
          </Button>
        </div>
      )}
    </div>
  )
}
