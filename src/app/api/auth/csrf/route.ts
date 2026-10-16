import { NextResponse } from "next/server"
import { generateCsrfToken, CSRF_COOKIE_NAME } from "@/lib/auth-security"

export const dynamic = "force-dynamic"

export async function GET() {
  const token = generateCsrfToken()
  const response = NextResponse.json(
    { csrfToken: token },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  )

  const isProd = process.env.NODE_ENV === "production"

  response.cookies.set(CSRF_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60, // 24 hours
  })

  return response
}
