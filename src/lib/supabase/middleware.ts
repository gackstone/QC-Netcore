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

  const isAuthPage = request.nextUrl.pathname.startsWith("/login")
  const isSetupPage = request.nextUrl.pathname.startsWith("/setup")
  const isDemoPage = request.nextUrl.pathname.startsWith("/demo")
  const isLandingPage = request.nextUrl.pathname.startsWith("/landing")
  const isApiRoute = request.nextUrl.pathname.startsWith("/api")
  const isPwaAsset =
    request.nextUrl.pathname === "/service-worker.js" ||
    request.nextUrl.pathname === "/manifest.webmanifest" ||
    request.nextUrl.pathname === "/offline.html" ||
    request.nextUrl.pathname === "/apple-touch-icon.png" ||
    request.nextUrl.pathname.startsWith("/icons/")

  if (isApiRoute || isSetupPage || isDemoPage || isLandingPage || isPwaAsset) {
    return supabaseResponse
  }

  if (!user && !isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    return NextResponse.redirect(url)
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
