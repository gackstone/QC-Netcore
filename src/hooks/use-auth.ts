"use client"

import { useEffect, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useAuthStore } from "@/stores/auth-store"

export function useAuth() {
  const router = useRouter()
  const {
    user,
    company,
    branch,
    branches,
    isLoading,
    setUser,
    setCompany,
    setBranch,
    setBranches,
    fetchUserData,
    bootstrapAuth,
    signOut,
  } = useAuthStore()
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    let isMounted = true
    const supabase = createClient()

    bootstrapAuth().finally(() => {
      if (isMounted) setInitialized(true)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return
      if (session?.user) {
        await fetchUserData(session.user.id)
      } else if (event === "SIGNED_OUT") {
        setUser(null)
        setCompany(null)
        setBranch(null)
        setBranches([])
      }
      setInitialized(true)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [bootstrapAuth, fetchUserData, setUser, setCompany, setBranch, setBranches])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      router.push("/dashboard")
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
    router.push("/")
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
