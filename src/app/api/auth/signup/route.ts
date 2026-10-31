import { createClient } from "@supabase/supabase-js"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { signUpSchema } from "@/lib/validations"
import {
  checkIpRateLimit,
  generateSecureToken,
  getClientIp,
  hashPassword,
  recordIpFailure,
  sanitizeText,
  setAuthSessionCookies,
  verifyCsrfToken,
} from "@/lib/auth-security"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

const DEFAULT_CATEGORIES = [
  { name: "Groceries", description: "Everyday food and household items", sort_order: 1 },
  { name: "Beverages", description: "Drinks, juices, and refreshments", sort_order: 2 },
  { name: "Dairy & Bakery", description: "Milk, bread, and baked goods", sort_order: 3 },
  { name: "Snacks", description: "Chips, biscuits, and confectionery", sort_order: 4 },
  { name: "Personal Care", description: "Toiletries and hygiene products", sort_order: 5 },
  { name: "Cleaning", description: "Detergents and cleaning supplies", sort_order: 6 },
  { name: "Electronics", description: "Phone accessories and gadgets", sort_order: 7 },
  { name: "Stationery", description: "Pens, books, and office supplies", sort_order: 8 },
]

export async function POST(request: Request) {
  const clientIp = getClientIp(request)
  const ipCheck = checkIpRateLimit(clientIp)
  if (!ipCheck.allowed) {
    return NextResponse.json(
      { error: "Too many attempts from your network. Please try again later." },
      { status: 429 }
    )
  }

  let createdUserId: string | null = null
  let createdCompanyId: string | null = null
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const body = await request.json()

    // 1. Validate & sanitize input on the server
    const parsed = signUpSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check your registration details" },
        { status: 400 }
      )
    }

    const { storeName, fullName, email, phone, password, csrfToken } = parsed.data

    // 2. Verify CSRF token
    const csrfValid = await verifyCsrfToken(csrfToken)
    if (!csrfValid) {
      return NextResponse.json(
        { error: "Invalid or expired security token. Please refresh and try again." },
        { status: 403 }
      )
    }

    const cleanStoreName = sanitizeText(storeName, 100)
    const cleanFullName = sanitizeText(fullName, 100)
    const cleanEmail = sanitizeText(email, 150).toLowerCase()
    const cleanPhone = sanitizeText(phone, 25)

    // 3. Check if email or store name is already registered
    const { data: existingUser } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("email", cleanEmail)
      .is("deleted_at", null)
      .maybeSingle()

    if (existingUser) {
      recordIpFailure(clientIp)
      return NextResponse.json(
        { error: "Unable to create account with the provided details. Try signing in instead." },
        { status: 400 }
      )
    }

    const { data: existingStore } = await supabaseAdmin
      .from("companies")
      .select("id")
      .ilike("name", cleanStoreName)
      .is("deleted_at", null)
      .maybeSingle()

    const finalStoreName = existingStore
      ? `${cleanStoreName} (${Math.floor(1000 + Math.random() * 9000)})`
      : cleanStoreName

    // 4. Create Merchant Store (companies record)
    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .insert({
        name: finalStoreName,
        phone: cleanPhone || null,
        email: cleanEmail,
        country: "Kenya",
        currency: "KES",
        settings: {
          tax_rate: 16.0,
          tax_inclusive: false,
          low_stock_threshold: 10,
        },
      })
      .select()
      .single()

    if (companyError || !company) {
      return NextResponse.json(
        { error: "Failed to create merchant store. Please try again." },
        { status: 500 }
      )
    }
    createdCompanyId = company.id

    // 5. Create Default Main Branch
    const { data: branch, error: branchError } = await supabaseAdmin
      .from("branches")
      .insert({
        company_id: company.id,
        name: "Main Branch",
        phone: cleanPhone || null,
        email: cleanEmail,
        is_active: true,
      })
      .select()
      .single()

    if (branchError || !branch) {
      await supabaseAdmin.from("companies").delete().eq("id", company.id)
      createdCompanyId = null
      return NextResponse.json(
        { error: "Failed to initialize store branch. Please try again." },
        { status: 500 }
      )
    }

    // 6. Create User in Supabase Auth (confirmed immediately so user can sign in right away)
    const requireVerification = process.env.REQUIRE_EMAIL_VERIFICATION === "true"
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: !requireVerification,
      user_metadata: {
        full_name: cleanFullName,
        phone: cleanPhone,
        company_id: company.id,
        role: "owner",
      },
    })

    if (authError || !authUser.user) {
      await supabaseAdmin.from("branches").delete().eq("id", branch.id)
      await supabaseAdmin.from("companies").delete().eq("id", company.id)
      createdCompanyId = null
      recordIpFailure(clientIp)
      return NextResponse.json(
        { error: "Could not register account. An account with this email may already exist." },
        { status: 400 }
      )
    }

    createdUserId = authUser.user.id
    const passwordHash = hashPassword(password)
    const nowIso = new Date().toISOString()

    // 7. Insert Owner Profile into public.users
    // Try inserting with extended migration 013 columns first, fallback to base columns if migration 013 not yet run
    let profileError: unknown = null
    const extendedInsert = await supabaseAdmin.from("users").upsert({
      id: authUser.user.id,
      company_id: company.id,
      branch_id: branch.id,
      email: cleanEmail,
      full_name: cleanFullName,
      phone: cleanPhone,
      password_hash: passwordHash,
      role: "owner",
      status: requireVerification ? "pending" : "active",
      is_active: !requireVerification,
      email_verified_at: requireVerification ? null : nowIso,
      last_login_at: nowIso,
      failed_attempts: 0,
      must_change_password: false,
    }, { onConflict: "id" })

    if (extendedInsert.error) {
      const fallbackInsert = await supabaseAdmin.from("users").upsert({
        id: authUser.user.id,
        company_id: company.id,
        branch_id: branch.id,
        email: cleanEmail,
        full_name: cleanFullName,
        phone: cleanPhone,
        role: "owner",
        is_active: true,
      })
      profileError = fallbackInsert.error
    }

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
      await supabaseAdmin.from("branches").delete().eq("id", branch.id)
      await supabaseAdmin.from("companies").delete().eq("id", company.id)
      createdUserId = null
      createdCompanyId = null
      return NextResponse.json(
        { error: "Failed to create owner profile. Please try again." },
        { status: 500 }
      )
    }

    // 8. Seed Default Store Categories & Owner Role
    await Promise.allSettled([
      supabaseAdmin.from("categories").insert(
        DEFAULT_CATEGORIES.map((c) => ({
          company_id: company.id,
          ...c,
        }))
      ),
      supabaseAdmin.from("roles").insert({
        company_id: company.id,
        name: "Owner",
        description: "Full access to all store features",
        permissions: [
          "companies.view", "companies.edit",
          "branches.view", "branches.create", "branches.edit", "branches.delete",
          "users.view", "users.create", "users.edit", "users.delete",
          "products.view", "products.create", "products.edit", "products.delete",
          "sales.view", "sales.create", "sales.edit", "sales.delete",
          "reports.view", "settings.view", "settings.edit",
        ],
        is_system: true,
      }),
    ])

    // 9. Create signed email verification record (for verification link workflow)
    try {
      const { tokenHash } = generateSecureToken(32)
      await supabaseAdmin.from("email_verifications").insert({
        user_id: authUser.user.id,
        email: cleanEmail,
        token_hash: tokenHash,
        otp_code: Math.floor(100000 + Math.random() * 900000).toString(),
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        verified_at: requireVerification ? null : nowIso,
      })
    } catch {
      // Optional table if migration 013 not yet run
    }

    // 10. If immediate activation is enabled (default), sign the user in automatically
    if (!requireVerification) {
      const cookieStore = await cookies()
      const maxAgeSeconds = 8 * 60 * 60
      const isProd = process.env.NODE_ENV === "production"
      const pendingCookies: { name: string; value: string; options: Record<string, unknown> }[] = []

      const supabaseSSR = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return cookieStore.getAll()
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value, options }) => {
                pendingCookies.push({
                  name,
                  value,
                  options: {
                    ...options,
                    secure: isProd,
                    sameSite: "lax",
                    path: "/",
                    maxAge: (options?.maxAge as number | undefined) ?? maxAgeSeconds,
                  },
                })
              })
            },
          },
        }
      )

      await supabaseSSR.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })

      const response = NextResponse.json(
        {
          success: true,
          autoSignedIn: true,
          redirectTo: "/dashboard",
          message: "Store and owner account created! Redirecting to dashboard...",
        },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        }
      )

      for (const c of pendingCookies) {
        response.cookies.set(c.name, c.value, c.options as Parameters<typeof response.cookies.set>[2])
      }

      setAuthSessionCookies(response, {
        rememberMe: false,
        userId: authUser.user.id,
        role: "owner",
        merchantId: company.id,
      })

      return response
    }

    return NextResponse.json({
      success: true,
      autoSignedIn: false,
      requiresVerification: true,
      message: "Account created! Please check your email to verify your account before signing in.",
    })
  } catch {
    if (createdUserId) {
      await supabaseAdmin.auth.admin.deleteUser(createdUserId).catch(() => {})
    }
    if (createdCompanyId) {
      try {
        await supabaseAdmin.from("companies").delete().eq("id", createdCompanyId)
      } catch {
        // Ignore cleanup errors
      }
    }
    return NextResponse.json(
      { error: "An unexpected error occurred during registration. Please try again." },
      { status: 500 }
    )
  }
}
