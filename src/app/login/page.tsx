import { Suspense } from "react"
import { AuthPortal } from "@/components/auth/auth-portal"

export const metadata = {
  title: "Sign In & Create Store | QC POS",
  description: "Sign in to your Quantum POS account or register a new store.",
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>}>
      <AuthPortal initialMode="signin" />
    </Suspense>
  )
}
