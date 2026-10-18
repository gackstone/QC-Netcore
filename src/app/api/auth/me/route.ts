import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-security"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET() {
  try {
    let userId: string | null = null
    let userEmail: string | null = null

    // 1. Try Supabase SSR authenticated user
    try {
      const supabase = await createServerSupabaseClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.id) {
        userId = user.id
        userEmail = user.email ?? null
      }
    } catch {
      // Supabase SSR auth check failed or unavailable
    }

    // 2. Fallback to qc_pos_session cookie if SSR session not yet synced
    const cookieStore = await cookies()
    if (!userId) {
      const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value
      if (sessionCookie) {
        try {
          const decoded = JSON.parse(
            Buffer.from(sessionCookie, "base64url").toString("utf8")
          )
          if (decoded?.uid && (!decoded.exp || decoded.exp > Date.now())) {
            userId = decoded.uid
          }
        } catch {
          // Invalid session cookie
        }
      }
    }

    if (!userId) {
      return NextResponse.json({
        success: false,
        user: null,
        company: null,
        branch: null,
        branches: [],
      })
    }

    const admin = getSupabaseAdmin()

    // 3. Fetch user profile
    const { data: userData } = await admin
      .from("users")
      .select("*")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (!userData) {
      // Fallback if profile row is missing
      return NextResponse.json({
        success: true,
        user: {
          id: userId,
          email: userEmail,
          role: "owner",
          company_id: null,
        },
        company: null,
        branch: null,
        branches: [],
      })
    }

    // 4. Fetch company & branches
    let companyData = null
    let branchesData: any[] = []

    if (userData.company_id) {
      const [compRes, branchRes] = await Promise.all([
        admin
          .from("companies")
          .select("*")
          .eq("id", userData.company_id)
          .maybeSingle(),
        admin
          .from("branches")
          .select("*")
          .eq("company_id", userData.company_id)
          .eq("is_active", true)
          .order("created_at", { ascending: false }),
      ])
      companyData = compRes.data ?? null
      branchesData = branchRes.data ?? []
    }

    const currentBranch =
      branchesData.find((b) => b.id === userData.branch_id) ||
      branchesData[0] ||
      null

    return NextResponse.json(
      {
        success: true,
        user: userData,
        company: companyData,
        branch: currentBranch,
        branches: branchesData,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    )
  } catch (error) {
    console.error("Error in /api/auth/me:", error)
    return NextResponse.json(
      {
        success: false,
        user: null,
        company: null,
        branch: null,
        branches: [],
      },
      { status: 500 }
    )
  }
}
