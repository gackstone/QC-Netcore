import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { CSRF_COOKIE_NAME, generateCsrfToken } from "@/lib/auth-security"

export async function GET() {
  const cookieStore = await cookies()
  let csrfToken = cookieStore.get(CSRF_COOKIE_NAME)?.value

  if (!csrfToken || csrfToken.length < 32) {
    csrfToken = generateCsrfToken()
  }

  const response = NextResponse.json(
    { csrfToken },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  )

  response.cookies.set(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60,
  })

  return response
}
