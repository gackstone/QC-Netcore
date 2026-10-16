"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, AlertCircle, Loader2, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading")
  const [message, setMessage] = useState<string>("Verifying your email address...")

  useEffect(() => {
    const token = searchParams.get("token")
    if (!token) {
      setStatus("error")
      setMessage("No verification token was provided in the link.")
      return
    }

    fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (res.redirected) {
          window.location.href = res.url
          return
        }
        if (res.ok) {
          setStatus("success")
          setMessage("Your email has been verified! You can now sign in.")
        } else {
          const data = await res.json().catch(() => ({}))
          setStatus("error")
          setMessage(data.error || "Verification link is invalid or has expired.")
        }
      })
      .catch(() => {
        setStatus("error")
        setMessage("Network error verifying email. Please try again.")
      })
  }, [searchParams])

  return (
    <div className="min-h-screen bg-[#030712] text-white flex flex-col justify-center items-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#080d1c] p-8 shadow-2xl text-center space-y-6">
        <div className="flex justify-center">
          <div className="h-16 w-16 rounded-2xl bg-gradient-to-tr from-[#287cff]/20 to-[#7c3cff]/20 flex items-center justify-center border border-white/10">
            {status === "loading" && <Loader2 className="h-8 w-8 text-[#287cff] animate-spin" />}
            {status === "success" && <CheckCircle2 className="h-8 w-8 text-emerald-400" />}
            {status === "error" && <AlertCircle className="h-8 w-8 text-rose-400" />}
          </div>
        </div>

        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {status === "loading" && "Verifying Email"}
            {status === "success" && "Email Verified!"}
            {status === "error" && "Verification Failed"}
          </h1>
          <p className="mt-2 text-sm text-slate-400">{message}</p>
        </div>

        <div className="pt-2">
          {status === "success" && (
            <Link href="/login">
              <Button className="w-full bg-gradient-to-r from-[#287cff] to-[#7c3cff] hover:opacity-95 text-white h-11">
                Proceed to Sign In <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          )}
          {status === "error" && (
            <Link href="/login">
              <Button variant="outline" className="w-full border-white/10 text-white hover:bg-white/5 h-11">
                Back to Sign In
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#030712] flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>}>
      <VerifyEmailContent />
    </Suspense>
  )
}
