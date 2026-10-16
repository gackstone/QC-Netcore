import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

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

  const isAuthPage =
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/forgot-password")
  const isResetPasswordPage = pathname.startsWith("/reset-password")
  const isSetupPage = pathname.startsWith("/setup")
  const isDemoPage = pathname.startsWith("/demo")
  const isLandingPage = pathname.startsWith("/landing")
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
    pathname.startsWith("/icons/")

  if (isSetupPage || isDemoPage || isLandingPage || isPwaAsset || isResetPasswordPage) {
    return supabaseResponse
  }

  // Protect API routes: return 401 JSON if unauthenticated on private API routes
  if (isApiRoute) {
    if (isPublicApiRoute) {
      return supabaseResponse
    }
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    return supabaseResponse
  }

  // Unauthenticated users visiting any protected POS page are redirected to Sign In with ?next=
  if (!user && !isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    if (pathname !== "/") {
      url.searchParams.set("next", pathname)
    }
    return NextResponse.redirect(url)
  }

  // Fetch user's role & status when authenticated
  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("role, is_active, status, must_change_password")
      .eq("id", user.id)
      .is("deleted_at", null)
      .maybeSingle()

    if (profile && (profile.is_active === false || profile.status === "disabled")) {
      const url = request.nextUrl.clone()
      url.pathname = "/login"
      return NextResponse.redirect(url)
    }

    if (profile?.must_change_password && !isResetPasswordPage) {
      const url = request.nextUrl.clone()
      url.pathname = "/reset-password"
      url.searchParams.set("first_login", "1")
      return NextResponse.redirect(url)
    }

    const role = profile?.role || "cashier"

    // Logged-in users visiting Sign In / Sign Up are redirected to Dashboard (or /pos for cashier)
    if (isAuthPage) {
      const url = request.nextUrl.clone()
      const nextParam = request.nextUrl.searchParams.get("next")
      if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
        url.pathname = nextParam
        url.search = ""
      } else {
        url.pathname = role === "cashier" ? "/pos" : "/"
        url.search = ""
      }
      return NextResponse.redirect(url)
    }

    // Role-Based Access Control (RBAC):
    // - cashier: sales only (/pos, /sales)
    // - manager: sales, products, reports, dashboard, inventory, customers, suppliers, purchases, expenses
    // - owner / admin: everything including /users, /roles, /branches, /settings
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
        url.pathname = "/"
        return NextResponse.redirect(url)
      }
    }
  }

  return supabaseResponse
}
