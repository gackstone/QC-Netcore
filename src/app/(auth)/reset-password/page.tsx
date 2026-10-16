"use client"

import { Suspense, useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Eye,
  EyeOff,
  Lock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  KeyRound,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { evaluatePasswordStrength } from "@/lib/validations"
import { cn } from "@/lib/utils"
import toast from "react-hot-toast"

function ResetPasswordContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const isFirstLogin = searchParams.get("first_login") === "1"
  const [token, setToken] = useState<string>("")
  const [csrfToken, setCsrfToken] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  // Read token from query string and immediately scrub it from the browser URL bar so tokens never linger in URLs/history
  useEffect(() => {
    const queryToken = searchParams.get("token")
    if (queryToken) {
      setToken(queryToken)
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", "/reset-password")
      }
    }
  }, [searchParams])

  const fetchCsrf = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/csrf", { cache: "no-store" })
      const data = await res.json()
      if (data.csrfToken) setCsrfToken(data.csrfToken)
    } catch {
      // Ignore
    }
  }, [])

  useEffect(() => {
    fetchCsrf()
  }, [fetchCsrf])

  const strength = evaluatePasswordStrength(password)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError("Password must be at least 8 characters")
      return
    }
    if (!strength.checks.hasUpper || !strength.checks.hasLower || !strength.checks.hasNumber) {
      setError("Password must include uppercase, lowercase, and at least one number")
      return
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match")
      return
    }

    setLoading(true)
    try {
      let activeCsrf = csrfToken
      if (!activeCsrf) {
        const cRes = await fetch("/api/auth/csrf", { cache: "no-store" })
        const cData = await cRes.json()
        activeCsrf = cData.csrfToken || ""
        setCsrfToken(activeCsrf)
      }

      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token || undefined,
          password,
          confirmPassword,
          csrfToken: activeCsrf,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Failed to reset password")
        await fetchCsrf()
        return
      }

      setSuccess(true)
      toast.success("Password updated!")
      setTimeout(() => {
        router.replace(isFirstLogin ? "/" : "/login")
      }, 1500)
    } catch {
      setError("Network error. Please check your connection and try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-center items-center bg-[#fafafa] dark:bg-[#030712] text-foreground px-4 py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 h-80 w-80 rounded-full bg-[#287cff]/15 blur-[110px]"
      />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link href="/login" className="inline-flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#030712] border border-[#287cff]/30 shadow-[0_0_24px_rgba(40,124,255,0.25)]">
              <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
                <path
                  d="M16 2L28 9V23L16 30L4 23V9L16 2Z"
                  stroke="url(#qcResetGrad)"
                  strokeWidth="2.2"
                  fill="none"
                />
                <path
                  d="M16 8L22 11.5V18.5L16 22L10 18.5V11.5L16 8Z"
                  fill="url(#qcResetGrad)"
                />
                <circle cx="16" cy="15" r="3" fill="#030712" />
                <defs>
                  <linearGradient id="qcResetGrad" x1="4" y1="2" x2="28" y2="30">
                    <stop stopColor="#287cff" />
                    <stop offset="1" stopColor="#7c3cff" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <div className="text-left">
              <span className="block text-xl font-extrabold tracking-tight bg-gradient-to-r from-[#287cff] to-[#7c3cff] bg-clip-text text-transparent">
                QC POS
              </span>
              <span className="block text-xs text-muted-foreground">
                Security Update
              </span>
            </div>
          </Link>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card/95 backdrop-blur-xl p-6 sm:p-7 shadow-[0_12px_40px_rgba(0,0,0,0.08)] dark:shadow-[0_16px_48px_rgba(0,0,0,0.5)]">
          <h1 className="text-xl font-bold tracking-tight">
            {isFirstLogin ? "Set Your New Password" : "Create New Password"}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            {isFirstLogin
              ? "For security, you must change your temporary default password before accessing the POS."
              : "Choose a strong new password for your QC POS account."}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs font-medium text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success ? (
            <div className="mt-5 space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-medium text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Your password has been updated! Redirecting...</span>
              </div>
              <Link href={isFirstLogin ? "/" : "/login"} className="block">
                <Button className="w-full h-11 min-h-[44px]">Continue</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <input type="hidden" name="csrfToken" value={csrfToken} />

              <div className="space-y-1.5">
                <Label htmlFor="reset-password">New Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="reset-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Min 8 chars, upper, lower & number"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (error) setError(null)
                    }}
                    className="pl-10 pr-12 h-11 min-h-[44px]"
                    required
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {password.length > 0 && (
                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Password strength:</span>
                      <span className="font-semibold">{strength.label}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 h-1.5">
                      {[1, 2, 3, 4].map((level) => (
                        <div
                          key={level}
                          className={cn(
                            "h-full rounded-full transition-all duration-300",
                            strength.score >= level ? strength.color : "bg-muted"
                          )}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reset-confirm">Confirm New Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="reset-confirm"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value)
                      if (error) setError(null)
                    }}
                    className="pl-10 pr-12 h-11 min-h-[44px]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 min-h-[44px] bg-gradient-to-r from-[#287cff] to-[#7c3cff] hover:opacity-95 text-white font-semibold border-0 cursor-pointer"
              >
                {loading ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Updating Password...
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <KeyRound className="h-4 w-4" />
                    Update Password
                  </span>
                )}
              </Button>

              {!isFirstLogin && (
                <div className="pt-2 text-center">
                  <Link
                    href="/login"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Sign In
                  </Link>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  )
}
