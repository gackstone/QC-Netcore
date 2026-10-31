import { createServerSupabaseClient } from "@/lib/supabase/server"

// Shared auth helper for PayHero integration API routes — mirrors the
// inline pattern used across the existing API (SSR session → users profile).

export interface CallerProfile {
  id: string
  company_id: string
  branch_id: string | null
  role: string
  full_name: string | null
  email: string | null
}

export type AuthResult =
  | { profile: CallerProfile; error: null }
  | { profile: null; error: { status: number; message: string } }

export async function authenticate(roles?: string[]): Promise<AuthResult> {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user: caller },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !caller) {
      return { profile: null, error: { status: 401, message: "Unauthorized" } }
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("id, company_id, branch_id, role, full_name, email")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile) {
      return { profile: null, error: { status: 401, message: "Unauthorized" } }
    }

    if (roles && !roles.includes(callerProfile.role)) {
      return {
        profile: null,
        error: { status: 403, message: "Forbidden" },
      }
    }

    return { profile: callerProfile as CallerProfile, error: null }
  } catch {
    return { profile: null, error: { status: 401, message: "Unauthorized" } }
  }
}

/** Map PayHeroError-ish failures to safe client responses. */
export function payHeroErrorResponse(error: unknown): { status: number; message: string } {
  const anyErr = error as { code?: string; statusCode?: number; message?: string; name?: string }
  if (anyErr?.name === "PayHeroError" || anyErr?.name === "PayHeroAuthError" || anyErr?.name === "PayHeroStkPushError") {
    const status =
      typeof anyErr.statusCode === "number" && anyErr.statusCode >= 400 && anyErr.statusCode < 600
        ? anyErr.statusCode
        : 502
    return { status, message: anyErr.message || "PayHero request failed" }
  }
  return { status: 500, message: "Internal server error" }
}
