import { createClient } from "@/lib/supabase/client"
import { create } from "zustand"
import type { User, Company, Branch } from "@/types"

const DEFAULT_COMPANY_ID = "a0000000-0000-0000-0000-000000000001"

interface AuthState {
  user: User | null
  company: Company | null
  branch: Branch | null
  branches: Branch[]
  isLoading: boolean
  setUser: (user: User | null) => void
  setCompany: (company: Company | null) => void
  setBranch: (branch: Branch | null) => void
  setBranches: (branches: Branch[]) => void
  fetchUserData: (authId: string) => Promise<void>
  bootstrapAuth: () => Promise<void>
  signOut: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  company: null,
  branch: null,
  branches: [],
  isLoading: true,

  setUser: (user) => set({ user, ...(user === null ? { isLoading: false } : {}) }),
  setCompany: (company) => set({ company }),
  setBranch: (branch) => set({ branch }),
  setBranches: (branches) => set({ branches }),

  bootstrapAuth: async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "same-origin" })
      if (res.ok) {
        const data = await res.json()
        if (data?.user) {
          set({
            user: data.user,
            company: data.company,
            branch: data.branch,
            branches: data.branches || [],
            isLoading: false,
          })
          return
        }
      }
    } catch (e) {
      // Fallback
    }
    set({ isLoading: false })
  },

  fetchUserData: async (authId: string) => {
    const supabase = createClient()
    set({ isLoading: true })

    try {
      const { data: userData } = await supabase
        .from("users")
        .select("*")
        .eq("id", authId)
        .maybeSingle()

      if (!userData) {
        set({ isLoading: false, user: null, company: null, branch: null, branches: [] })
        return
      }

      const { data: companyData } = await supabase
        .from("companies")
        .select("*")
        .eq("id", userData.company_id)
        .maybeSingle()

      const { data: branchesData } = await supabase
        .from("branches")
        .select("*")
        .eq("company_id", userData.company_id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })

      const currentBranch =
        branchesData?.find((b) => b.id === userData.branch_id) ||
        branchesData?.[0] ||
        null

      set({
        user: userData,
        company: companyData,
        branch: currentBranch,
        branches: branchesData || [],
        isLoading: false,
      })
    } catch (error) {
      console.error("Error fetching user data:", error)
      set({ isLoading: false })
    }
  },

  signOut: async () => {
    const supabase = createClient()
    await Promise.allSettled([
      supabase.auth.signOut(),
      typeof window !== "undefined"
        ? fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" })
        : Promise.resolve(),
    ])
    if (typeof window !== "undefined") {
      try {
        if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: "CLEAR_PRIVATE_CACHE" })
        }
        if ("caches" in window) {
          const keys = await caches.keys()
          await Promise.all(
            keys
              .filter((k) => k.endsWith("-pages") || k.endsWith("-data"))
              .map((k) => caches.delete(k))
          )
        }
      } catch {
        // Ignore cache cleanup errors during signout
      }
    }
    set({ user: null, company: null, branch: null, branches: [], isLoading: false })
  },
}))
