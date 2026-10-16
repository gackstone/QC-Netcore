import fs from "node:fs"
import path from "node:path"
import { redirect } from "next/navigation"
import { createServerSupabaseClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export default async function RootPage() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .is("deleted_at", null)
      .maybeSingle()

    if (profile?.role === "cashier") {
      redirect("/pos")
    }
    redirect("/dashboard")
  }

  // Read the existing public landing page HTML and render it seamlessly
  const landingPath = path.join(process.cwd(), "public/landing.html")
  const landingHtml = fs.readFileSync(landingPath, "utf8")

  return (
    <div
      dangerouslySetInnerHTML={{ __html: landingHtml }}
      style={{ minHeight: "100vh", width: "100%" }}
    />
  )
}
