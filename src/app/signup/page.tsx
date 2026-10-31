import { Suspense } from "react"
import { AuthPortal } from "@/components/auth/auth-portal"

export const metadata = {
  title: "Create Your Store & Owner Account | QC POS",
  description: "Register your business and create a new store owner account on Quantum POS.",
}

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      }
    >
      <AuthPortal initialMode="signup" />
    </Suspense>
  )
}
