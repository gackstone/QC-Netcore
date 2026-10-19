"use client"

import * as React from "react"
import { Suspense, useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Store,
  User as UserIcon,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthBrand } from "@/components/auth/auth-brand"
import { ShowcasePanel } from "@/components/auth/showcase-panel"
import { evaluatePasswordStrength } from "@/lib/validations"
import { cn } from "@/lib/utils"
import toast from "react-hot-toast"

export type AuthMode = "signin" | "signup"

interface AuthPortalProps {
  initialMode?: AuthMode
}

function AuthPortalContent({ initialMode = "signin" }: AuthPortalProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const modeParam = searchParams.get("mode")
  const [mode, setMode] = useState<AuthMode>(
    modeParam === "signup" ? "signup" : initialMode
  )
  const [csrfToken, setCsrfToken] = useState<string>("")

  // Sign In state
  const [identifier, setIdentifier] = useState("")
  const [signInPassword, setSignInPassword] = useState("")
  const [showSignInPassword, setShowSignInPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [signInLoading, setSignInLoading] = useState(false)
  const [signInError, setSignInError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // Sign Up state
  const [storeName, setStoreName] = useState("")
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [signUpPassword, setSignUpPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showSignUpPassword, setShowSignUpPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [signUpLoading, setSignUpLoading] = useState(false)
  const [signUpError, setSignUpError] = useState<string | null>(null)
  const [signUpSuccess, setSignUpSuccess] = useState<string | null>(null)

  const fetchCsrf = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/csrf", { cache: "no-store" })
      const data = await res.json()
      if (data.csrfToken) {
        setCsrfToken(data.csrfToken)
      }
    } catch {
      // Ignore network hiccup on initial CSRF fetch
    }
  }, [])

  useEffect(() => {
    fetchCsrf()
  }, [fetchCsrf])

  // Check URL query notices (e.g., verified=1 or error=...)
  useEffect(() => {
    const verified = searchParams.get("verified")
    const errParam = searchParams.get("error")
    if (verified === "1") {
      toast.success("Email verified! You can now sign in.")
    } else if (errParam === "expired_verification_token") {
      setSignInError("Your verification link has expired. Please request a new one.")
    } else if (errParam === "invalid_verification_token") {
      setSignInError("Invalid verification link.")
    }
  }, [searchParams])

  // Switch between Sign In and Sign Up without a full page reload
  const handleToggleMode = (targetMode: AuthMode) => {
    setMode(targetMode)
    setSignInError(null)
    setSignUpError(null)
    setSignUpSuccess(null)
    setFieldErrors({})
    if (typeof window !== "undefined") {
      const nextParam = searchParams.get("next")
      const nextQuery = nextParam ? `&next=${encodeURIComponent(nextParam)}` : ""
      const newPath =
        targetMode === "signup"
          ? `/login?mode=signup${nextQuery}`
          : `/login${nextParam ? `?next=${encodeURIComponent(nextParam)}` : ""}`
      window.history.replaceState(null, "", newPath)
    }
  }

  const validateSignInClient = (): boolean => {
    const errs: Record<string, string> = {}
    if (!identifier.trim()) {
      errs.identifier = "Please enter your email or username"
    }
    if (!signInPassword) {
      errs.signInPassword = "Please enter your password"
    }
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSignInError(null)
    if (!validateSignInClient()) return

    setSignInLoading(true)
    try {
      let activeCsrf = csrfToken
      if (!activeCsrf) {
        const cRes = await fetch("/api/auth/csrf", { cache: "no-store" })
        const cData = await cRes.json()
        activeCsrf = cData.csrfToken || ""
        setCsrfToken(activeCsrf)
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password: signInPassword,
          rememberMe,
          csrfToken: activeCsrf,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setSignInError(data.error || "Invalid email or password")
        await fetchCsrf()
        return
      }

      toast.success("Welcome back!")
      const requestedNext = searchParams.get("next")
      let safeNext: string | null = null

      if (requestedNext) {
        try {
          const decoded = decodeURIComponent(requestedNext).trim()
          if (
            decoded.startsWith("/") &&
            !decoded.startsWith("//") &&
            !decoded.startsWith("/\\") &&
            !decoded.includes("\\") &&
            !decoded.includes(":") &&
            /^\/[a-zA-Z0-9_\-\/]*$/.test(decoded.split("?")[0]) &&
            !decoded.startsWith("/login") &&
            decoded !== "/"
          ) {
            safeNext = decoded
          }
        } catch {
          safeNext = null
        }
      }

      const fallback = data.user?.role === "cashier" ? "/pos" : "/dashboard"
      const targetUrl = data.user?.mustChangePassword
        ? "/reset-password?first_login=1"
        : safeNext || data.redirectTo || fallback

      router.replace(targetUrl)
      router.refresh()
    } catch {
      setSignInError("Network error. Please check your connection and try again.")
    } finally {
      setSignInLoading(false)
    }
  }

  const passwordStrength = evaluatePasswordStrength(signUpPassword)

  const validateSignUpClient = (): boolean => {
    const errs: Record<string, string> = {}
    if (storeName.trim().length < 2) {
      errs.storeName = "Business / store name must be at least 2 characters"
    }
    if (fullName.trim().length < 2) {
      errs.fullName = "Full name must be at least 2 characters"
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "Please enter a valid email address"
    }
    if (phone.trim().length < 7 || !/^[+\d\s\-()]+$/.test(phone.trim())) {
      errs.phone = "Please enter a valid phone number (e.g. +254 712 345 678)"
    }
    if (signUpPassword.length < 8) {
      errs.signUpPassword = "Password must be at least 8 characters"
    } else if (
      !passwordStrength.checks.hasUpper ||
      !passwordStrength.checks.hasLower ||
      !passwordStrength.checks.hasNumber
    ) {
      errs.signUpPassword =
        "Password must include uppercase, lowercase, and at least one number"
    }
    if (signUpPassword !== confirmPassword) {
      errs.confirmPassword = "Passwords do not match"
    }
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSignUpError(null)
    setSignUpSuccess(null)
    if (!validateSignUpClient()) return

    setSignUpLoading(true)
    try {
      let activeCsrf = csrfToken
      if (!activeCsrf) {
        const cRes = await fetch("/api/auth/csrf", { cache: "no-store" })
        const cData = await cRes.json()
        activeCsrf = cData.csrfToken || ""
        setCsrfToken(activeCsrf)
      }

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName: storeName.trim(),
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          password: signUpPassword,
          confirmPassword,
          csrfToken: activeCsrf,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setSignUpError(data.error || "Registration failed. Please check your details.")
        await fetchCsrf()
        return
      }

      if (data.autoSignedIn) {
        toast.success("Store & owner account created!")
        router.replace(data.redirectTo || "/dashboard")
        router.refresh()
        return
      }

      setSignUpSuccess(
        data.message ||
          "Your store and owner account have been created! You can now sign in."
      )
      toast.success("Account created!")
    } catch {
      setSignUpError("Network error. Please check your connection and try again.")
    } finally {
      setSignUpLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen w-full grid-cols-1 bg-background lg:grid-cols-2">
      {/* ==================== LEFT: FORM PANEL ==================== */}
      <div className="relative flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-[400px]">
          <AuthBrand className="mb-8" />

          {mode === "signin" ? (
            /* ==================== SIGN IN FORM ==================== */
            <div>
              <h1 className="text-[30px] font-bold leading-tight tracking-tight">
                Welcome back
              </h1>
              <p className="mt-1.5 text-[15px] text-muted-foreground">
                Sign in to your account
              </p>

              {signInError && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs font-medium text-destructive"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{signInError}</span>
                </div>
              )}

              <form onSubmit={handleSignInSubmit} noValidate className="mt-7 space-y-4">
                <input type="hidden" name="csrfToken" value={csrfToken} />

                <div className="space-y-1.5">
                  <Label htmlFor="signin-identifier" className="text-[13px] font-medium">
                    Email
                  </Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signin-identifier"
                      name="identifier"
                      type="text"
                      autoComplete="username"
                      placeholder="you@example.com or username"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value)
                        if (fieldErrors.identifier) {
                          setFieldErrors((prev) => ({ ...prev, identifier: "" }))
                        }
                      }}
                      className={cn(
                        "h-12 rounded-xl pl-10 text-[15px]",
                        fieldErrors.identifier &&
                          "border-destructive focus-visible:ring-destructive"
                      )}
                      required
                      autoFocus
                    />
                  </div>
                  {fieldErrors.identifier && (
                    <p className="text-xs text-destructive mt-1">
                      {fieldErrors.identifier}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="signin-password" className="text-[13px] font-medium">
                      Password
                    </Label>
                    <Link
                      href="/forgot-password"
                      className="text-[13px] font-medium text-muted-foreground hover:text-foreground underline-offset-4 hover:underline py-1"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signin-password"
                      name="password"
                      type={showSignInPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={signInPassword}
                      onChange={(e) => {
                        setSignInPassword(e.target.value)
                        if (fieldErrors.signInPassword) {
                          setFieldErrors((prev) => ({ ...prev, signInPassword: "" }))
                        }
                      }}
                      className={cn(
                        "h-12 rounded-xl pl-10 pr-12 text-[15px]",
                        fieldErrors.signInPassword &&
                          "border-destructive focus-visible:ring-destructive"
                      )}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPassword(!showSignInPassword)}
                      aria-label={showSignInPassword ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      {showSignInPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.signInPassword && (
                    <p className="text-xs text-destructive mt-1">
                      {fieldErrors.signInPassword}
                    </p>
                  )}
                </div>

                {/* Remember Me */}
                <div className="flex items-center justify-between pt-0.5">
                  <label
                    htmlFor="remember-me"
                    className="inline-flex min-h-[44px] items-center gap-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground cursor-pointer select-none"
                  >
                    <input
                      id="remember-me"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-input accent-foreground cursor-pointer"
                    />
                    <span>Remember me for 30 days</span>
                  </label>
                </div>

                <Button
                  type="submit"
                  disabled={signInLoading}
                  className="mt-1 w-full h-12 rounded-xl bg-foreground text-background hover:opacity-90 text-[15px] font-semibold shadow-none border-0 cursor-pointer"
                >
                  {signInLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Signing in...
                    </span>
                  ) : (
                    "Sign In"
                  )}
                </Button>
              </form>

              <div className="mt-6 text-center text-[13px] text-muted-foreground">
                New to QC POS?{" "}
                <button
                  type="button"
                  onClick={() => handleToggleMode("signup")}
                  className="font-semibold text-foreground underline-offset-4 hover:underline cursor-pointer"
                >
                  Create a store owner account
                </button>
              </div>
            </div>
          ) : (
            /* ==================== SIGN UP FORM ==================== */
            <div>
              <h1 className="text-[30px] font-bold leading-tight tracking-tight">
                Create your store
              </h1>
              <p className="mt-1.5 text-[15px] text-muted-foreground">
                Register your business and owner account.
              </p>

              {signUpError && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs font-medium text-destructive"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{signUpError}</span>
                </div>
              )}

              {signUpSuccess && (
                <div
                  role="status"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p>{signUpSuccess}</p>
                    <button
                      type="button"
                      onClick={() => handleToggleMode("signin")}
                      className="mt-2 font-bold underline cursor-pointer"
                    >
                      Proceed to Sign In →
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSignUpSubmit} noValidate className="mt-7 space-y-3.5">
                <input type="hidden" name="csrfToken" value={csrfToken} />

                {/* Business / Store Name */}
                <div className="space-y-1.5">
                  <Label htmlFor="signup-store" className="text-[13px] font-medium">
                    Business / Store Name <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Store className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signup-store"
                      name="storeName"
                      type="text"
                      placeholder="e.g. Quantum Electronics Ltd"
                      value={storeName}
                      onChange={(e) => {
                        setStoreName(e.target.value)
                        if (fieldErrors.storeName) {
                          setFieldErrors((prev) => ({ ...prev, storeName: "" }))
                        }
                      }}
                      className={cn(
                        "h-12 rounded-xl pl-10 text-[15px]",
                        fieldErrors.storeName && "border-destructive"
                      )}
                      required
                    />
                  </div>
                  {fieldErrors.storeName && (
                    <p className="text-xs text-destructive">{fieldErrors.storeName}</p>
                  )}
                </div>

                {/* Full Name */}
                <div className="space-y-1.5">
                  <Label htmlFor="signup-name" className="text-[13px] font-medium">
                    Owner Full Name <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signup-name"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Jane Wanjiku"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value)
                        if (fieldErrors.fullName) {
                          setFieldErrors((prev) => ({ ...prev, fullName: "" }))
                        }
                      }}
                      className={cn(
                        "h-12 rounded-xl pl-10 text-[15px]",
                        fieldErrors.fullName && "border-destructive"
                      )}
                      required
                    />
                  </div>
                  {fieldErrors.fullName && (
                    <p className="text-xs text-destructive">{fieldErrors.fullName}</p>
                  )}
                </div>

                {/* Email & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-email" className="text-[13px] font-medium">
                      Email Address <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="signup-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="owner@shop.co.ke"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value)
                          if (fieldErrors.email) {
                            setFieldErrors((prev) => ({ ...prev, email: "" }))
                          }
                        }}
                        className={cn(
                          "h-12 rounded-xl pl-10 text-[15px]",
                          fieldErrors.email && "border-destructive"
                        )}
                        required
                      />
                    </div>
                    {fieldErrors.email && (
                      <p className="text-xs text-destructive">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="signup-phone" className="text-[13px] font-medium">
                      Phone Number <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="signup-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="+254 712 345 678"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value)
                          if (fieldErrors.phone) {
                            setFieldErrors((prev) => ({ ...prev, phone: "" }))
                          }
                        }}
                        className={cn(
                          "h-12 rounded-xl pl-10 text-[15px]",
                          fieldErrors.phone && "border-destructive"
                        )}
                        required
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p className="text-xs text-destructive">{fieldErrors.phone}</p>
                    )}
                  </div>
                </div>

                {/* Password */}
                <div className="space-y-1.5">
                  <Label htmlFor="signup-password" className="text-[13px] font-medium">
                    Password <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signup-password"
                      name="password"
                      type={showSignUpPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Min 8 chars, upper, lower & number"
                      value={signUpPassword}
                      onChange={(e) => {
                        setSignUpPassword(e.target.value)
                        if (fieldErrors.signUpPassword) {
                          setFieldErrors((prev) => ({ ...prev, signUpPassword: "" }))
                        }
                      }}
                      className={cn(
                        "h-12 rounded-xl pl-10 pr-12 text-[15px]",
                        fieldErrors.signUpPassword && "border-destructive"
                      )}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                      aria-label={showSignUpPassword ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showSignUpPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {/* Password Strength Meter */}
                  {signUpPassword.length > 0 && (
                    <div className="pt-1 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Password strength:</span>
                        <span className="font-semibold">{passwordStrength.label}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 h-1.5">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={cn(
                              "h-full rounded-full transition-all duration-300",
                              passwordStrength.score >= level
                                ? passwordStrength.color
                                : "bg-muted"
                            )}
                          />
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground pt-0.5">
                        <span className={cn(passwordStrength.checks.minLength && "text-emerald-600 dark:text-emerald-400")}>
                          ✓ At least 8 characters
                        </span>
                        <span className={cn(passwordStrength.checks.hasUpper && passwordStrength.checks.hasLower && "text-emerald-600 dark:text-emerald-400")}>
                          ✓ Upper & lowercase
                        </span>
                        <span className={cn(passwordStrength.checks.hasNumber && "text-emerald-600 dark:text-emerald-400")}>
                          ✓ At least 1 number
                        </span>
                        <span className={cn(passwordStrength.checks.hasSpecial && "text-emerald-600 dark:text-emerald-400")}>
                          ✓ Special symbol (!@#)
                        </span>
                      </div>
                    </div>
                  )}

                  {fieldErrors.signUpPassword && (
                    <p className="text-xs text-destructive">
                      {fieldErrors.signUpPassword}
                    </p>
                  )}
                </div>

                {/* Confirm Password */}
                <div className="space-y-1.5">
                  <Label htmlFor="signup-confirm-password" className="text-[13px] font-medium">
                    Confirm Password <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signup-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value)
                        if (fieldErrors.confirmPassword) {
                          setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }))
                        }
                      }}
                      className={cn(
                        "h-12 rounded-xl pl-10 pr-12 text-[15px]",
                        fieldErrors.confirmPassword && "border-destructive"
                      )}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="text-xs text-destructive">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={signUpLoading}
                  className="w-full h-12 rounded-xl mt-2 bg-foreground text-background hover:opacity-90 text-[15px] font-semibold shadow-none border-0 cursor-pointer"
                >
                  {signUpLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating Store & Account...
                    </span>
                  ) : (
                    "Create Store & Owner Account"
                  )}
                </Button>
              </form>

              <div className="mt-5 text-center text-[13px] text-muted-foreground">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => handleToggleMode("signin")}
                  className="font-semibold text-foreground underline-offset-4 hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================== RIGHT: SHOWCASE PANEL ==================== */}
      <ShowcasePanel variant="login" />
    </div>
  )
}

export function AuthPortal(props: AuthPortalProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <AuthPortalContent {...props} />
    </Suspense>
  )
}
