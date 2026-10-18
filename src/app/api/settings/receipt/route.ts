import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@supabase/supabase-js"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-security"
import type { ReceiptSettings } from "@/types"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  ticket_prefix: "TKT",
  date_format: "YYYYMMDD",
  include_time: false,
  sequence_length: 4,
  paper_size: "80mm",
  show_logo: true,
  show_pin: true,
  show_cashier: true,
  show_customer: true,
  show_barcode: true,
  receipt_header: "Quantum Electronics",
  receipt_footer: "Thank you for shopping with us! Karibu tena.",
}

export async function GET() {
  try {
    let userId: string | null = null

    try {
      const supabase = await createServerSupabaseClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.id) userId = user.id
    } catch {
      // Fallback
    }

    const cookieStore = await cookies()
    if (!userId) {
      const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value
      if (sessionCookie) {
        try {
          const decoded = JSON.parse(
            Buffer.from(sessionCookie, "base64url").toString("utf8")
          )
          if (decoded?.uid && (!decoded.exp || decoded.exp > Date.now())) {
            userId = decoded.uid
          }
        } catch {
          // Invalid session
        }
      }
    }

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const admin = getSupabaseAdmin()
    const { data: userRecord } = await admin
      .from("users")
      .select("company_id, role")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (!userRecord || !userRecord.company_id) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 })
    }

    const { data: company } = await admin
      .from("companies")
      .select("name, phone, email, address, pin_number, settings")
      .eq("id", userRecord.company_id)
      .maybeSingle()

    const rawSettings = (company?.settings as Record<string, any>) || {}
    const storedReceipt = rawSettings.receipt_settings || {}

    const mergedSettings: ReceiptSettings = {
      ...DEFAULT_RECEIPT_SETTINGS,
      ...storedReceipt,
      receipt_header: storedReceipt.receipt_header || (company as any)?.receipt_header || DEFAULT_RECEIPT_SETTINGS.receipt_header,
      receipt_footer: storedReceipt.receipt_footer || (company as any)?.receipt_footer || DEFAULT_RECEIPT_SETTINGS.receipt_footer,
    }

    return NextResponse.json({
      success: true,
      settings: mergedSettings,
      company: {
        name: company?.name || "Quantum POS",
        phone: company?.phone,
        email: company?.email,
        address: company?.address,
        pinNumber: company?.pin_number,
      },
    })
  } catch (error: any) {
    console.error("Receipt settings fetch error:", error)
    return NextResponse.json({ error: error.message || "Failed to load receipt settings" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    let userId: string | null = null

    try {
      const supabase = await createServerSupabaseClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user?.id) userId = user.id
    } catch {
      // Fallback
    }

    const cookieStore = await cookies()
    if (!userId) {
      const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value
      if (sessionCookie) {
        try {
          const decoded = JSON.parse(
            Buffer.from(sessionCookie, "base64url").toString("utf8")
          )
          if (decoded?.uid && (!decoded.exp || decoded.exp > Date.now())) {
            userId = decoded.uid
          }
        } catch {
          // Invalid session
        }
      }
    }

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const admin = getSupabaseAdmin()
    const { data: userRecord } = await admin
      .from("users")
      .select("company_id, role")
      .eq("id", userId)
      .is("deleted_at", null)
      .maybeSingle()

    if (!userRecord || !userRecord.company_id) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 })
    }

    if (!["owner", "admin"].includes(userRecord.role)) {
      return NextResponse.json(
        { error: "Permission denied: Only store owners and administrators can modify receipt settings" },
        { status: 403 }
      )
    }

    const updatedSettings = (await request.json()) as ReceiptSettings

    // Fetch existing settings
    const { data: company } = await admin
      .from("companies")
      .select("settings")
      .eq("id", userRecord.company_id)
      .maybeSingle()

    const currentSettings = (company?.settings as Record<string, any>) || {}
    const newSettings = {
      ...currentSettings,
      receipt_settings: updatedSettings,
    }

    // Persist to company
    const { error: updateError } = await admin
      .from("companies")
      .update({
        settings: newSettings,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userRecord.company_id)

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: "Receipt settings updated successfully",
      settings: updatedSettings,
    })
  } catch (error: any) {
    console.error("Receipt settings save error:", error)
    return NextResponse.json({ error: error.message || "Failed to save receipt settings" }, { status: 500 })
  }
}
