import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const ROLES_THAT_CAN_BE_ASSIGNED = ["manager", "cashier", "viewer"] as const
const ROLES_THAT_CAN_CREATE_USERS = ["owner", "admin"] as const

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()

    const { data: { user: caller }, error: authError } = await supabase.auth.getUser()
    if (authError || !caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("id, company_id, role, branch_id")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!(ROLES_THAT_CAN_CREATE_USERS as readonly string[]).includes(callerProfile.role)) {
      return NextResponse.json({ error: "Forbidden — only owners and admins can create staff accounts" }, { status: 403 })
    }

    const body = await request.json()
    const { email, password, full_name, phone, role, branch_id } = body

    if (!email || !password || !full_name) {
      return NextResponse.json(
        { error: "Email, password, and full name are required" },
        { status: 400 }
      )
    }

    const requestedRole = role || "cashier"
    if (!(ROLES_THAT_CAN_BE_ASSIGNED as readonly string[]).includes(requestedRole)) {
      return NextResponse.json(
        { error: "Staff accounts can only be assigned manager, cashier, or viewer roles" },
        { status: 403 }
      )
    }

    const { data: authUser, error: createAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password,
      email_confirm: true,
      user_metadata: {
        full_name: full_name.trim(),
        company_id: callerProfile.company_id,
        role: requestedRole,
      },
    })

    if (createAuthError) {
      return NextResponse.json(
        { error: "Could not create staff user. Email may already be in use." },
        { status: 400 }
      )
    }

    const { error: createProfileError } = await supabaseAdmin
      .from("users")
      .insert({
        id: authUser.user.id,
        company_id: callerProfile.company_id,
        email: email.trim().toLowerCase(),
        full_name: full_name.trim(),
        phone: phone?.trim() || null,
        role: requestedRole,
        branch_id: branch_id || callerProfile.branch_id,
        is_active: true,
      })

    if (createProfileError) {
      await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
      return NextResponse.json(
        { error: "Failed to create user profile" },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, user_id: authUser.user.id })
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
