"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/hooks/use-auth"
import { createClient } from "@/lib/supabase/client"

export default function HomePage() {
  const { user, isAuthenticated, isLoading } = useAuth()
  const router = useRouter()
  const [authChecked, setAuthChecked] = useState(false)
  const [hasSession, setHasSession] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getSession().then(({ data: { session } }) => {
      setHasSession(!!session)
      setAuthChecked(true)
    })
  }, [])

  useEffect(() => {
    if (!isLoading && authChecked) {
      if (isAuthenticated) {
        router.replace("/pos")
      } else if (hasSession && !user) {
        router.replace("/setup")
      } else {
        router.replace("/landing.html")
      }
    }
  }, [isAuthenticated, isLoading, authChecked, hasSession, user, router])

  return (
    <div className="flex h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  )
}
