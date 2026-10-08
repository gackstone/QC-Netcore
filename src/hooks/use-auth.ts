"use client"

import { useEffect, useState, useCallback } from "react"
import { useRouter, usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useAuthStore } from "@/stores/auth-store"

export function useAuth() {
  const router = useRouter()
  const pathname = usePathname()
  const { user, company, branch, branches, isLoading, setUser, setCompany, setBranch, setBranches, fetchUserData, signOut } = useAuthStore()
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    const supabase = createClient()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (session?.user) {
          await fetchUserData(session.user.id)
        } else {
          setUser(null)
          setCompany(null)
          setBranch(null)
          setBranches([])
        }
        setInitialized(true)
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      router.push("/")
      router.refresh()
    },
    [router]
  )

  const signUp = useCallback(
    async (email: string, password: string) => {
      const supabase = createClient()
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
    },
    []
  )

  const handleSignOut = useCallback(async () => {
    await signOut()
    router.push("/login")
    router.refresh()
  }, [signOut, router])

  return {
    user,
    company,
    branch,
    branches,
    isLoading: isLoading || !initialized,
    isAuthenticated: !!user,
    signIn,
    signUp,
    signOut: handleSignOut,
    setBranch,
  }
}
