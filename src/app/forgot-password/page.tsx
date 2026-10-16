"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  Mail,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Send,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [csrfToken, setCsrfToken] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMessage(null)

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address")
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

      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          csrfToken: activeCsrf,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Unable to process request. Please try again.")
        await fetchCsrf()
        return
      }

      setSuccessMessage(
        data.message ||
          "If an account exists for this email, we have sent a password reset link."
      )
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
                  stroke="url(#qcForgotGrad)"
                  strokeWidth="2.2"
                  fill="none"
                />
                <path
                  d="M16 8L22 11.5V18.5L16 22L10 18.5V11.5L16 8Z"
                  fill="url(#qcForgotGrad)"
                />
                <circle cx="16" cy="15" r="3" fill="#030712" />
                <defs>
                  <linearGradient id="qcForgotGrad" x1="4" y1="2" x2="28" y2="30">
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
                Account Recovery
              </span>
            </div>
          </Link>
        </div>

        <div className="rounded-2xl border border-border/80 bg-card/95 backdrop-blur-xl p-6 sm:p-7 shadow-[0_12px_40px_rgba(0,0,0,0.08)] dark:shadow-[0_16px_48px_rgba(0,0,0,0.5)]">
          <h1 className="text-xl font-bold tracking-tight">Forgot your password?</h1>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Enter your account email and we will send you a time-limited, single-use link to reset your password.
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

          {successMessage ? (
            <div className="mt-5 space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-medium text-emerald-700 dark:text-emerald-300 leading-relaxed"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
              <Link href="/login" className="block">
                <Button variant="outline" className="w-full h-11 min-h-[44px]">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Sign In
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <input type="hidden" name="csrfToken" value={csrfToken} />

              <div className="space-y-1.5">
                <Label htmlFor="forgot-email">Email Address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@store.co.ke"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (error) setError(null)
                    }}
                    className={cn(
                      "pl-10 h-11 min-h-[44px]",
                      error && "border-destructive"
                    )}
                    required
                    autoFocus
                  />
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
                    Sending Reset Link...
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <Send className="h-4 w-4" />
                    Send Reset Link
                  </span>
                )}
              </Button>

              <div className="pt-2 text-center">
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
