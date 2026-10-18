import { createClient } from "@supabase/supabase-js"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { loginSchema } from "@/lib/validations"
import {
  checkIpRateLimit,
  clearIpFailures,
  getClientIp,
  recordIpFailure,
  sanitizeText,
  setAuthSessionCookies,
  verifyCsrfToken,
} from "@/lib/auth-security"

const GENERIC_AUTH_ERROR = "Invalid email or password"
const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_DURATION_MS = 15 * 60 * 1000 // 15 minutes

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function POST(request: Request) {
  const clientIp = getClientIp(request)

  // 1. Check IP rate limit
  const ipCheck = checkIpRateLimit(clientIp)
  if (!ipCheck.allowed) {
    return NextResponse.json(
      {
        error: "Too many failed login attempts from your network. Please try again in 15 minutes.",
        code: "IP_RATE_LIMITED",
      },
      { status: 429 }
    )
  }

  try {
    const body = await request.json()

    // 2. Validate & sanitize input on the server
    const parsed = loginSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || GENERIC_AUTH_ERROR },
        { status: 400 }
      )
    }

    const { identifier, password, rememberMe, csrfToken } = parsed.data

    // 3. Verify CSRF token
    const csrfValid = await verifyCsrfToken(csrfToken)
    if (!csrfValid) {
      return NextResponse.json(
        { error: "Invalid or expired security token. Please refresh and try again." },
        { status: 403 }
      )
    }

    const cleanIdentifier = sanitizeText(identifier, 150).toLowerCase()
    const supabaseAdmin = getSupabaseAdmin()

    // 4. Resolve user by email or username (parameterized query via Supabase PostgREST)
    let userRecord: Record<string, unknown> | null = null

    if (cleanIdentifier.includes("@")) {
      const { data } = await supabaseAdmin
        .from("users")
        .select("*")
        .eq("email", cleanIdentifier)
        .is("deleted_at", null)
        .maybeSingle()
      userRecord = data
    } else {
      // Try username first, fallback to full_name match if username column isn't populated yet
      const { data: byUsername, error: usernameErr } = await supabaseAdmin
        .from("users")
        .select("*")
        .ilike("username", cleanIdentifier)
        .is("deleted_at", null)
        .maybeSingle()

      if (!usernameErr && byUsername) {
        userRecord = byUsername
      } else {
        const { data: byName } = await supabaseAdmin
          .from("users")
          .select("*")
          .ilike("full_name", cleanIdentifier)
          .is("deleted_at", null)
          .maybeSingle()
        userRecord = byName
      }
    }

    // 5. Check account lockout before attempting password verification
    if (userRecord) {
      const lockedUntilStr = userRecord.locked_until as string | null | undefined
      if (lockedUntilStr) {
        const lockedUntilTime = new Date(lockedUntilStr).getTime()
        if (lockedUntilTime > Date.now()) {
          const minutesLeft = Math.max(1, Math.ceil((lockedUntilTime - Date.now()) / 60000))
          return NextResponse.json(
            {
              error: `Account is temporarily locked due to 5 failed login attempts. Try again in ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"}.`,
              code: "ACCOUNT_LOCKED",
            },
            { status: 423 }
          )
        }
      }

      // Check account status (disabled / pending)
      const status = (userRecord.status as string | undefined) || (userRecord.is_active ? "active" : "disabled")
      if (status === "disabled" || userRecord.is_active === false) {
        return NextResponse.json(
          { error: "This account has been disabled. Please contact your store administrator." },
          { status: 403 }
        )
      }
      if (status === "pending") {
        return NextResponse.json(
          {
            error: "Please verify your email address before signing in.",
            code: "EMAIL_UNVERIFIED",
          },
          { status: 403 }
        )
      }
    }

    const targetEmail = (userRecord?.email as string | undefined) || cleanIdentifier
    if (!targetEmail.includes("@")) {
      recordIpFailure(clientIp)
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 })
    }

    // 6. Prepare SSR Supabase client with HttpOnly, Secure, SameSite=Lax cookies and appropriate maxAge
    const cookieStore = await cookies()
    const maxAgeSeconds = rememberMe ? 30 * 24 * 60 * 60 : 8 * 60 * 60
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

    const { data: signInData, error: signInError } = await supabaseSSR.auth.signInWithPassword({
      email: targetEmail,
      password,
    })

    if (signInError || !signInData.user) {
      recordIpFailure(clientIp)

      // Increment failed_attempts and lock account for 15 minutes on 5th failed attempt
      if (userRecord?.id) {
        const prevAttempts = Number(userRecord.failed_attempts ?? 0)
        const nextAttempts = prevAttempts + 1
        const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS
        const lockedUntil = shouldLock
          ? new Date(Date.now() + LOCKOUT_DURATION_MS).toISOString()
          : null

        try {
          await supabaseAdmin
            .from("users")
            .update({
              failed_attempts: nextAttempts,
              locked_until: lockedUntil,
              updated_at: new Date().toISOString(),
            })
            .eq("id", userRecord.id)
        } catch {
          // Ignore if migration 013 hasn't been applied yet
        }

        if (shouldLock) {
          return NextResponse.json(
            {
              error:
                "Account locked for 15 minutes after 5 failed login attempts.",
              code: "ACCOUNT_LOCKED",
            },
            { status: 423 }
          )
        }
      }

      // Check if failure was specifically due to unconfirmed email in Supabase Auth
      if (signInError?.message?.toLowerCase().includes("email not confirmed")) {
        return NextResponse.json(
          {
            error: "Please verify your email address before signing in.",
            code: "EMAIL_UNVERIFIED",
          },
          { status: 403 }
        )
      }

      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 })
    }

    // 7. Successful authentication — ensure profile exists, reset failed_attempts, update last_login_at
    clearIpFailures(clientIp)

    if (!userRecord) {
      const { data: fetchedProfile } = await supabaseAdmin
        .from("users")
        .select("*")
        .eq("id", signInData.user.id)
        .is("deleted_at", null)
        .maybeSingle()
      userRecord = fetchedProfile
    }

    // Check if email_verified_at is required & missing when REQUIRE_EMAIL_VERIFICATION is enabled
    if (
      process.env.REQUIRE_EMAIL_VERIFICATION === "true" &&
      userRecord &&
      !userRecord.email_verified_at &&
      !signInData.user.email_confirmed_at
    ) {
      await supabaseSSR.auth.signOut()
      return NextResponse.json(
        {
          error: "Please verify your email address using the link sent to your inbox before signing in.",
          code: "EMAIL_UNVERIFIED",
        },
        { status: 403 }
      )
    }

    if (userRecord?.id) {
      try {
        await supabaseAdmin
          .from("users")
          .update({
            failed_attempts: 0,
            locked_until: null,
            last_login_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", userRecord.id)
      } catch {
        // Fallback if new columns are not yet migrated
        await supabaseAdmin
          .from("users")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", userRecord.id)
      }
    }

    const role = (userRecord?.role as string) || "cashier"
    const merchantId = (userRecord?.company_id as string) || ""
    const mustChangePassword = Boolean(
      userRecord?.must_change_password ||
        signInData.user.user_metadata?.must_change_password
    )

    // Determine post-login redirect based on role
    const defaultRedirect = role === "cashier" ? "/pos" : "/dashboard"

    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: signInData.user.id,
          email: signInData.user.email,
          name: userRecord?.full_name || signInData.user.email,
          role,
          merchantId,
          mustChangePassword,
        },
        redirectTo: mustChangePassword ? "/reset-password?first_login=1" : defaultRedirect,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    )

    // Apply Supabase SSR session cookies
    for (const c of pendingCookies) {
      response.cookies.set(c.name, c.value, c.options as Parameters<typeof response.cookies.set>[2])
    }

    // Regenerate custom session ID cookie with HttpOnly, Secure, SameSite=Lax, and timeout
    setAuthSessionCookies(response, {
      rememberMe: Boolean(rememberMe),
      userId: signInData.user.id,
      role,
      merchantId,
    })

    return response
  } catch {
    return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 500 })
  }
}
