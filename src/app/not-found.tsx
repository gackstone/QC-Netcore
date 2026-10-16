import Link from "next/link"
import { ArrowLeft, Home, LogIn } from "lucide-react"

export default function NotFound() {
  return (
    <div className="relative min-h-screen w-full flex flex-col justify-center items-center bg-[#fafafa] dark:bg-[#030712] text-foreground px-4 py-8 overflow-hidden">
      {/* Background brand ambient glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 h-80 w-80 rounded-full bg-[#287cff]/15 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-32 left-1/3 h-80 w-80 rounded-full bg-[#7c3cff]/15 blur-[120px]"
      />

      <div className="relative z-10 w-full max-w-md text-center">
        {/* Brand Hexagon Logo */}
        <Link
          href="/"
          className="group inline-flex items-center gap-3 mb-6 focus:outline-none"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#030712] border border-[#287cff]/30 shadow-[0_0_28px_rgba(40,124,255,0.25)]">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <path
                d="M16 2L28 9V23L16 30L4 23V9L16 2Z"
                stroke="url(#qcNotFoundGrad)"
                strokeWidth="2.2"
                fill="none"
              />
              <path
                d="M16 8L22 11.5V18.5L16 22L10 18.5V11.5L16 8Z"
                fill="url(#qcNotFoundGrad)"
              />
              <circle cx="16" cy="15" r="3" fill="#030712" />
              <defs>
                <linearGradient id="qcNotFoundGrad" x1="4" y1="2" x2="28" y2="30">
                  <stop stopColor="#287cff" />
                  <stop offset="1" stopColor="#7c3cff" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </Link>

        {/* 404 Badge & Heading */}
        <div className="inline-block rounded-full bg-[#287cff]/10 border border-[#287cff]/20 px-3.5 py-1 text-xs font-semibold text-[#287cff] tracking-wide uppercase mb-3">
          Error 404
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Page Not Found
        </h1>
        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
          The page you requested does not exist or has been moved to a new route.
        </p>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#287cff] to-[#7c3cff] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_20px_rgba(40,124,255,0.3)] hover:opacity-95 transition-all cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>Go to Home</span>
          </Link>
          <Link
            href="/login"
            className="w-full sm:w-auto inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-card/80 backdrop-blur-md px-5 py-2.5 text-sm font-semibold hover:bg-muted transition-all cursor-pointer"
          >
            <LogIn className="h-4 w-4 text-[#287cff]" />
            <span>Sign In</span>
          </Link>
        </div>

        <div className="mt-10 border-t border-border/60 pt-6 text-xs text-muted-foreground">
          <p>QC POS &bull; Smart Cloud Point of Sale &bull; pos.quantumcode.co.ke</p>
        </div>
      </div>
    </div>
  )
}
