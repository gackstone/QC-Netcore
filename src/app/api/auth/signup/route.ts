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
import { createApiErrorResponse, logTechnicalError } from "@/lib/user-messages"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

const DEFAULT_CATEGORIES = [
  { name: "General Merchandise", description: "Everyday retail products", sort_order: 1 },
  { name: "Fast Moving Goods", description: "High turnover items", sort_order: 2 },
  { name: "Beverages & Drinks", description: "Bottled drinks and refreshments", sort_order: 3 },
  { name: "Snacks & Confectionery", description: "Packaged snacks and sweets", sort_order: 4 },
  { name: "Personal Care", description: "Toiletries and hygiene products", sort_order: 5 },
  { name: "Services", description: "Store services and labour", sort_order: 6 },
]

export async function POST(request: Request) {
  const clientIp = getClientIp(request)
  const ipCheck = checkIpRateLimit(clientIp)
  if (!ipCheck.allowed) {
    return createApiErrorResponse("AUTH_RATE_LIMITED", {
      status: 429,
      context: "SIGNUP_RATE_LIMIT",
      extra: { clientIp },
    })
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
        {
          ok: false,
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message || "Please check your registration details",
        },
        { status: 400 }
      )
    }

    const {
      storeName,
      fullName,
      email,
      phone,
      password,
      csrfToken,
      businessSector,
      businessType,
      businessNiches,
      county,
      town,
      branchCountBand,
      plan,
      billingInterval,
    } = parsed.data

    // 2. Verify CSRF token
    const csrfValid = await verifyCsrfToken(csrfToken)
    if (!csrfValid) {
      return createApiErrorResponse("AUTH_CSRF_INVALID", {
        status: 403,
        context: "SIGNUP_CSRF",
      })
    }

    const cleanStoreName = sanitizeText(storeName, 100)
    const cleanFullName = sanitizeText(fullName, 100)
    const cleanEmail = sanitizeText(email, 150).toLowerCase().trim()
    const cleanPhone = sanitizeText(phone, 25).trim()
    const cleanSector = sanitizeText(businessSector || "Retail & General Merchant", 100)
    const cleanType = sanitizeText(businessType || "General Retail", 100)
    const cleanCounty = sanitizeText(county || "Nairobi", 100)
    const cleanTown = sanitizeText(town || "Nairobi", 100)
    const cleanBranchBand = sanitizeText(branchCountBand || "1", 50)
    const cleanPlan = plan || "standard"
    const cleanBillingInterval = billingInterval || "monthly"

    // 3. Precheck: Verify email is not already taken in users
    const { data: existingUser } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("email", cleanEmail)
      .is("deleted_at", null)
      .maybeSingle()

    if (existingUser) {
      recordIpFailure(clientIp)
      return NextResponse.json(
        {
          ok: false,
          code: "AUTH_EMAIL_EXISTS",
          message: "An account with this email already exists. Please sign in instead.",
        },
        { status: 400 }
      )
    }

    // Check store name conflict
    const { data: existingStore } = await supabaseAdmin
      .from("companies")
      .select("id")
      .ilike("name", cleanStoreName)
      .is("deleted_at", null)
      .maybeSingle()

    const finalStoreName = existingStore
      ? `${cleanStoreName} (${Math.floor(1000 + Math.random() * 9000)})`
      : cleanStoreName

    // 4. Create User in Supabase Auth FIRST
    // This guarantees no orphaned companies/branches if Auth rejects the password or email
    const requireVerification = process.env.REQUIRE_EMAIL_VERIFICATION === "true"
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: !requireVerification,
      user_metadata: {
        full_name: cleanFullName,
        phone: cleanPhone,
        role: "owner",
      },
    })

    if (authError || !authUser.user) {
      recordIpFailure(clientIp)
      const errorMsg = authError?.message?.toLowerCase() || ""
      if (errorMsg.includes("already") || errorMsg.includes("registered") || errorMsg.includes("exists")) {
        return NextResponse.json(
          {
            ok: false,
            code: "AUTH_EMAIL_EXISTS",
            message: "An account with this email address already exists. Please sign in instead.",
          },
          { status: 400 }
        )
      }

      logTechnicalError("AUTH_CREATE_USER_FAILED", authError, { email: cleanEmail })
      return createApiErrorResponse("SIGNUP_FAILED", {
        status: 400,
        errorDetails: authError,
        context: "SIGNUP_AUTH_CREATE",
      })
    }

    createdUserId = authUser.user.id

    // 5. Atomic Tenant Provisioning via PostgreSQL RPC (Migration 020)
    let tenantProvisioned = false
    let provisionResult: {
      company_id: string
      branch_id: string
      subscription_id?: string
      trial_ends_at?: string
    } | null = null

    const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc("create_merchant_tenant", {
      p_user_id: authUser.user.id,
      p_email: cleanEmail,
      p_company_name: finalStoreName,
      p_owner_full_name: cleanFullName,
      p_phone: cleanPhone || null,
      p_business_sector: cleanSector,
      p_business_type: cleanType,
      p_business_niches: businessNiches || [],
      p_county: cleanCounty,
      p_town: cleanTown,
      p_branch_name: "Main Branch",
      p_branch_count_band: cleanBranchBand,
      p_plan: cleanPlan,
      p_billing_interval: cleanBillingInterval,
      p_is_complimentary: false,
    })

    if (!rpcError && rpcData?.ok) {
      tenantProvisioned = true
      createdCompanyId = rpcData.company_id
      provisionResult = {
        company_id: rpcData.company_id,
        branch_id: rpcData.branch_id,
        subscription_id: rpcData.subscription_id,
        trial_ends_at: rpcData.trial_ends_at,
      }
    } else {
      // If RPC is missing (e.g. migration 020 not yet applied), execute resilient fallback
      const rpcCode = (rpcError as { code?: string })?.code
      const isMissingRpc = rpcCode === "42883" || rpcCode === "PGRST202" || String(rpcError?.message).includes("function")

      if (isMissingRpc) {
        logTechnicalError("SIGNUP_RPC_FALLBACK", rpcError, { note: "Falling back to multi-step insert" })

        // 5a. Fallback: Create Company
        const { data: company, error: companyError } = await supabaseAdmin
          .from("companies")
          .insert({
            name: finalStoreName,
            phone: cleanPhone || null,
            email: cleanEmail,
            country: "Kenya",
            currency: "KES",
            business_sector: cleanSector,
            business_type: cleanType,
            business_niches: businessNiches || [],
            county: cleanCounty,
            town: cleanTown,
            branch_count_band: cleanBranchBand,
            onboarding_completed_at: new Date().toISOString(),
            settings: {
              tax_rate: 16.0,
              tax_inclusive: false,
              low_stock_threshold: 10,
              currency: "KES",
            },
          })
          .select()
          .single()

        if (companyError || !company) {
          // If custom onboarding columns failed due to older schema, retry with baseline columns
          const { data: baseCompany, error: baseCompanyError } = await supabaseAdmin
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
                currency: "KES",
              },
            })
            .select()
            .single()

          if (baseCompanyError || !baseCompany) {
            await supabaseAdmin.auth.admin.deleteUser(authUser.user.id).catch(() => {})
            return createApiErrorResponse("SIGNUP_FAILED", {
              status: 500,
              errorDetails: baseCompanyError || companyError,
              context: "SIGNUP_COMPANY_FALLBACK",
            })
          }
          createdCompanyId = baseCompany.id
        } else {
          createdCompanyId = company.id
        }

        // 5b. Fallback: Create Branch
        const { data: branch, error: branchError } = await supabaseAdmin
          .from("branches")
          .insert({
            company_id: createdCompanyId!,
            name: "Main Branch",
            phone: cleanPhone || null,
            email: cleanEmail,
            is_active: true,
          })
          .select()
          .single()

        if (branchError || !branch) {
          try { try { await supabaseAdmin.from("companies").delete().eq("id", createdCompanyId) } catch {} } catch {}
          await supabaseAdmin.auth.admin.deleteUser(authUser.user.id).catch(() => {})
          return createApiErrorResponse("SIGNUP_FAILED", {
            status: 500,
            errorDetails: branchError,
            context: "SIGNUP_BRANCH_FALLBACK",
          })
        }

        // 5c. Fallback: Insert Owner Profile
        const passwordHash = hashPassword(password)
        const nowIso = new Date().toISOString()
        const { error: profileError } = await supabaseAdmin.from("users").upsert(
          {
            id: authUser.user.id,
            company_id: createdCompanyId as string,
            branch_id: branch.id,
            email: cleanEmail,
            full_name: cleanFullName,
            phone: cleanPhone,
            password_hash: passwordHash,
            role: "owner",
            is_active: true,
            status: "active",
            email_verified_at: nowIso,
            last_login_at: nowIso,
            failed_attempts: 0,
            must_change_password: false,
          },
          { onConflict: "id" }
        )

        if (profileError) {
          // Minimal columns fallback
          await supabaseAdmin.from("users").upsert({
            id: authUser.user.id,
            company_id: createdCompanyId as string,
            branch_id: branch.id,
            email: cleanEmail,
            full_name: cleanFullName,
            phone: cleanPhone,
            role: "owner",
            is_active: true,
          })
        }

        // 5d. Fallback: Seed Categories and Roles
        await Promise.allSettled([
          supabaseAdmin.from("categories").insert(
            DEFAULT_CATEGORIES.map((c) => ({
              company_id: createdCompanyId,
              ...c,
            }))
          ),
          supabaseAdmin.from("roles").insert({
            company_id: createdCompanyId,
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

        // 5e. Fallback: Create 30-Day Trial Subscription row if subscriptions table exists
        try {
          const trialEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          await supabaseAdmin.from("subscriptions").insert({
            company_id: createdCompanyId,
            plan: cleanPlan,
            billing_interval: cleanBillingInterval,
            status: "trialing",
            trial_starts_at: nowIso,
            trial_ends_at: trialEnd,
          })
        } catch {
          // subscriptions table will be created by Migration 020
        }

        tenantProvisioned = true
        provisionResult = {
          company_id: createdCompanyId!,
          branch_id: branch.id,
        }
      } else {
        // RPC returned an unexpected error: rollback auth user
        await supabaseAdmin.auth.admin.deleteUser(authUser.user.id).catch(() => {})
        return createApiErrorResponse("SIGNUP_FAILED", {
          status: 500,
          errorDetails: rpcError,
          context: "SIGNUP_RPC_TRANSACTION",
        })
      }
    }

    if (!tenantProvisioned || !provisionResult) {
      await supabaseAdmin.auth.admin.deleteUser(authUser.user.id).catch(() => {})
      return createApiErrorResponse("SIGNUP_FAILED", {
        status: 500,
        context: "SIGNUP_NOT_PROVISIONED",
      })
    }

    // 6. Seed verification record if table exists
    try {
      const { tokenHash } = generateSecureToken(32)
      await supabaseAdmin.from("email_verifications").insert({
        user_id: authUser.user.id,
        email: cleanEmail,
        token_hash: tokenHash,
        otp_code: Math.floor(100000 + Math.random() * 900000).toString(),
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        verified_at: requireVerification ? null : new Date().toISOString(),
      })
    } catch {
      // Optional table
    }

    // 7. Auto Sign-In (unless email verification is strictly required)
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
          companyId: provisionResult.company_id,
          branchId: provisionResult.branch_id,
          message: "Store and owner account created! Setting up your workspace...",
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
        merchantId: provisionResult.company_id,
      })

      return response
    }

    return NextResponse.json({
      success: true,
      autoSignedIn: false,
      requiresVerification: true,
      message: "Store account created! Please verify your email to continue.",
    })
  } catch (error) {
    if (createdUserId) {
      await supabaseAdmin.auth.admin.deleteUser(createdUserId).catch(() => {})
    }
    if (createdCompanyId) {
      try { await supabaseAdmin.from("companies").delete().eq("id", createdCompanyId) } catch {}
    }

    return createApiErrorResponse("SIGNUP_FAILED", {
      status: 500,
      errorDetails: error,
      context: "SIGNUP_UNHANDLED_EXCEPTION",
    })
  }
}
