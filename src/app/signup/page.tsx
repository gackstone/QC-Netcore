import { Suspense } from "react"
import Link from "next/link"
import { AuthBrand } from "@/components/auth/auth-brand"
import { BusinessOnboardingWizard } from "@/components/auth/business-onboarding-wizard"

export const metadata = {
  title: "Start Your Free Trial | QC POS Kenya",
  description: "Set up your Kenyan retail or hospitality POS in under 2 minutes. Free 30-day trial with full M-Pesa STK push and inventory features.",
}

export default function SignUpPage() {
  return (
    <main className="min-h-screen bg-background flex flex-col justify-between">
      {/* Top Navigation */}
      <header className="border-b border-border/60 bg-background/95 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <AuthBrand />
          </Link>
          <div className="flex items-center gap-3 text-xs sm:text-sm">
            <span className="text-muted-foreground hidden sm:inline">Already registered?</span>
            <Link
              href="/login"
              className="px-3.5 py-1.5 rounded-xl border border-border font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col justify-center">
        <Suspense
          fallback={
            <div className="min-h-[50vh] flex items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          }
        >
          <BusinessOnboardingWizard />
        </Suspense>
      </div>

      {/* Footer */}
      <footer className="border-t border-border/60 py-6 text-center text-xs text-muted-foreground">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© {new Date().getFullYear()} Quantum Code Ltd. All rights reserved.</p>
          <p className="flex items-center gap-4">
            <Link href="/privacy" className="hover:underline">Privacy Policy</Link>
            <Link href="/terms" className="hover:underline">Terms of Service</Link>
            <Link href="/help" className="hover:underline">Support</Link>
          </p>
        </div>
      </footer>
    </main>
  )
}
