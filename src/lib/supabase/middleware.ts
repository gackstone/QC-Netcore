import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

/**
 * Strict open-redirect defense:
 * Validates ?next= so an attacker cannot redirect users to external sites.
 * Allows ONLY internal paths starting with a single '/' followed by alphanumeric characters, hyphens, and slashes.
 * Rejects anything with '//', '\', 'http:', 'https:', or encoded slashes (%2F%2F, %5C).
 */
export function getSafeRedirectUrl(nextParam: string | null, fallback: string = "/dashboard"): string {
  if (!nextParam) return fallback

  try {
    // Check for double encoded slashes or backslashes
    if (/%2f%2f/i.test(nextParam) || /%5c/i.test(nextParam)) {
      return fallback
    }

    const decoded = decodeURIComponent(nextParam).trim()

    // Must start with a single slash, reject protocol, double slashes, and backslashes
    if (
      !decoded.startsWith("/") ||
      decoded.startsWith("//") ||
      decoded.startsWith("/\\") ||
      decoded.includes("\\") ||
      decoded.includes(":")
    ) {
      return fallback
    }

    const [cleanPath, query] = decoded.split("?")

    // Path must strictly consist of allowed characters
    if (!/^\/[a-zA-Z0-9_\-\/]*$/.test(cleanPath)) {
      return fallback
    }

    // Never redirect back to landing or login routes
    if (
      cleanPath === "/" ||
      cleanPath === "/login" ||
      cleanPath.startsWith("/login") ||
      cleanPath === "/signup" ||
      cleanPath.startsWith("/signup")
    ) {
      return fallback
    }

    return query ? `${cleanPath}?${query}` : cleanPath
  } catch {
    return fallback
  }
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname

  const isLandingPage = pathname === "/" || pathname.startsWith("/landing")
  const isAuthPage =
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/verify-email")
  const isResetPasswordPage = pathname.startsWith("/reset-password")
  const isSetupPage = pathname.startsWith("/setup")
  const isDemoPage = pathname.startsWith("/demo")
  const isApiRoute = pathname.startsWith("/api")
  const isPublicApiRoute =
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/setup") ||
    pathname === "/api/mpesa/callback" ||
    pathname === "/api/payments/payhero/callback"
  const isPwaAsset =
    pathname === "/service-worker.js" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/offline.html" ||
    pathname === "/apple-touch-icon.png" ||
    pathname.startsWith("/icons/") ||
    pathname === "/favicon.ico"

  // Always allow PWA assets, demo, setup, or public assets
  if (isPwaAsset || isDemoPage || isSetupPage) {
    return supabaseResponse
  }

  // Handle API routes: return 401 JSON if unauthenticated on private API routes
  if (isApiRoute) {
    if (isPublicApiRoute) {
      return supabaseResponse
    }
    if (!user) {
      const sessionCookieVal = request.cookies.get("qc_pos_session")?.value
      if (sessionCookieVal) {
        try {
          const decoded = JSON.parse(
            Buffer.from(sessionCookieVal, "base64url").toString("utf8")
          )
          if (decoded?.uid && (!decoded.exp || decoded.exp > Date.now())) {
            return supabaseResponse
          }
        } catch {
          // Invalid session cookie
        }
      }
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    return supabaseResponse
  }

  const PROTECTED_ROUTE_PREFIXES = [
    "/dashboard",
    "/pos",
    "/sales",
    "/products",
    "/inventory",
    "/customers",
    "/suppliers",
    "/purchases",
    "/expenses",
    "/reports",
    "/users",
    "/roles",
    "/branches",
    "/settings",
  ]
  const isProtectedRoute = PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

  // Unauthenticated user handling
  if (!user) {
    // Landing page ("/") and auth pages (/login, /forgot-password, etc.) are public
    if (isLandingPage || isAuthPage) {
      return supabaseResponse
    }

    // Protected page access attempt: redirect to /login?next=<encoded_path>
    if (isProtectedRoute) {
      const safeNext = getSafeRedirectUrl(pathname + request.nextUrl.search, pathname)
      const url = request.nextUrl.clone()
      url.pathname = "/login"
      url.searchParams.set("next", safeNext)
      return NextResponse.redirect(url)
    }

    // Unmatched unknown paths: let Next.js render not-found.tsx
    return supabaseResponse
  }

  // Authenticated user handling: extract role from session cookie or database profile
  let role: string = (user.user_metadata?.role as string) || ""

  const sessionCookie = request.cookies.get("qc_pos_session")?.value
  if (sessionCookie) {
    try {
      const decoded = JSON.parse(Buffer.from(sessionCookie, "base64url").toString("utf8"))
      if (decoded && decoded.uid === user.id && decoded.exp > Date.now()) {
        if (decoded.role) {
          role = decoded.role
        }
      }
    } catch {
      // Ignore parse failure
    }
  }

  // Fallback to querying profile if role not found in session cookie
  if (!role) {
    try {
      const { data: profile } = await supabase
        .from("users")
        .select("role, is_active, status, must_change_password")
        .eq("id", user.id)
        .is("deleted_at", null)
        .maybeSingle()

      if (profile && (profile.is_active === false || profile.status === "disabled")) {
        const url = request.nextUrl.clone()
        url.pathname = "/login"
        url.searchParams.set("error", "account_disabled")
        return NextResponse.redirect(url)
      }

      if (profile?.must_change_password && !isResetPasswordPage) {
        const url = request.nextUrl.clone()
        url.pathname = "/reset-password"
        url.searchParams.set("first_login", "1")
        return NextResponse.redirect(url)
      }

      if (profile?.role) {
        role = profile.role
      }
    } catch {
      // Database query fallback
    }
  }

  if (!role) {
    role = "owner"
  }

  // Logged-in users who open "/" (landing) or auth pages (/login, /signup) are redirected
  if (isLandingPage || isAuthPage) {
    // Allow users to perform password reset even if logged in
    if (isResetPasswordPage) {
      return supabaseResponse
    }

    const nextParam = request.nextUrl.searchParams.get("next")
    const safeNext = getSafeRedirectUrl(nextParam, "/dashboard")

    const url = request.nextUrl.clone()
    url.search = ""

    if (role === "cashier") {
      const isAllowedCashierRoute =
        safeNext.startsWith("/pos") || safeNext.startsWith("/sales")
      url.pathname = isAllowedCashierRoute ? safeNext : "/pos"
    } else {
      url.pathname = safeNext
    }

    return NextResponse.redirect(url)
  }

  // Role-Based Access Control (RBAC):
  // - cashier: sales only (/pos, /sales)
  // - manager: everything except owner routes (/users, /roles, /branches, /settings)
  // - owner / admin: unrestricted
  if (role === "cashier") {
    const cashierAllowed =
      pathname.startsWith("/pos") || pathname.startsWith("/sales")
    if (!cashierAllowed) {
      const url = request.nextUrl.clone()
      url.pathname = "/pos"
      return NextResponse.redirect(url)
    }
  } else if (role === "manager") {
    const ownerOnlyRoutes = ["/users", "/roles", "/branches", "/settings"]
    const isOwnerRoute = ownerOnlyRoutes.some(
      (r) => pathname === r || pathname.startsWith(`${r}/`)
    )
    if (isOwnerRoute) {
      const url = request.nextUrl.clone()
      url.pathname = "/dashboard"
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}

