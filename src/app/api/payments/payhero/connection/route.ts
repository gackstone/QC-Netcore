import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import {
  verifyPayHeroCredentials,
  isPayHeroConfigured,
  PayHeroError,
} from "@/lib/integrations/payhero"
import {
  encryptCredentials,
  maskUsername,
  CredentialsCryptoError,
} from "@/lib/payments/credentials"
import { authenticate, payHeroErrorResponse } from "@/lib/payments/route-auth"
import { getClientIp } from "@/lib/auth-security"

// Per-tenant PayHero account connection.
// GET    — connection status (never returns secrets)
// POST   — connect / replace credentials (server-side validated + encrypted)
// DELETE — disconnect (tenant credentials stop being used; channels deactivated)

const MAX_CRED_LENGTH = 200

async function audit(
  admin: ReturnType<typeof getSupabaseAdmin>,
  params: {
    companyId: string
    userId: string
    recordId: string | null
    action: string
    new_data: Record<string, unknown>
    request: Request
  }
) {
  try {
    await admin.from("audit_logs").insert({
      company_id: params.companyId,
      user_id: params.userId,
      table_name: "payhero_connections",
      record_id: params.recordId,
      action: params.action,
      new_data: params.new_data,
      ip_address: getClientIp(params.request) !== "127.0.0.1" ? getClientIp(params.request) : null,
    })
  } catch (err) {
    console.warn("audit log insert failed:", err)
  }
}

export async function GET() {
  try {
    const auth = await authenticate(["owner", "admin", "manager"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const admin = getSupabaseAdmin()
    const { data: row } = await admin
      .from("payhero_connections")
      .select("id, api_username_masked, account_id, currency, status, last_error, last_verified_at, created_at, updated_at")
      .eq("company_id", auth.profile.company_id)
      .maybeSingle()

    if (row) {
      return NextResponse.json({
        connected: true,
        source: "tenant",
        connection: {
          api_username_masked: row.api_username_masked,
          account_id: row.account_id,
          currency: row.currency,
          status: row.status,
          last_error: row.last_error,
          last_verified_at: row.last_verified_at,
          updated_at: row.updated_at,
        },
      })
    }

    return NextResponse.json({
      connected: false,
      source: isPayHeroConfigured() ? "platform" : "none",
      connection: null,
    })
  } catch (error) {
    console.error("PayHero connection GET error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authenticate(["owner", "admin"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const body = await request.json()
    const apiUsername = typeof body.api_username === "string" ? body.api_username.trim() : ""
    const apiPassword = typeof body.api_password === "string" ? body.api_password.trim() : ""

    if (!apiUsername || !apiPassword) {
      return NextResponse.json(
        { error: "API username and password are required" },
        { status: 400 }
      )
    }
    if (apiUsername.length > MAX_CRED_LENGTH || apiPassword.length > MAX_CRED_LENGTH) {
      return NextResponse.json({ error: "Credentials are too long" }, { status: 400 })
    }

    const admin = getSupabaseAdmin()
    const { data: existing } = await admin
      .from("payhero_connections")
      .select("id, api_username_masked")
      .eq("company_id", auth.profile.company_id)
      .maybeSingle()

    // Server-side validation against PayHero (GET /wallets).
    let accountId: string | null = null
    let currency = "KES"
    let verified = false
    let warning: string | null = null

    try {
      const wallet = await verifyPayHeroCredentials(apiUsername, apiPassword)
      accountId = wallet.accountId
      currency = wallet.currency || "KES"
      verified = true
    } catch (error) {
      if (error instanceof PayHeroError && error.code === "PAYHERO_AUTH_ERROR") {
        return NextResponse.json(
          { error: "PayHero rejected these credentials. Check your API username and password." },
          { status: 400 }
        )
      }
      // Unreachable / timeout / non-auth HTTP error — allow saving, but be honest.
      warning =
        "Credentials saved, but PayHero could not be reached to verify them right now."
      console.warn("PayHero credential verification skipped:", error)
    }

    let encrypted: string
    try {
      encrypted = encryptCredentials({ apiUsername, apiPassword })
    } catch (error) {
      if (error instanceof CredentialsCryptoError) {
        return NextResponse.json({ error: error.message }, { status: 503 })
      }
      throw error
    }

    const nowIso = new Date().toISOString()
    const { data: row, error: upsertError } = await admin
      .from("payhero_connections")
      .upsert(
        {
          company_id: auth.profile.company_id,
          api_username_masked: maskUsername(apiUsername),
          encrypted_credentials: encrypted,
          account_id: accountId,
          currency,
          status: "connected",
          last_error: null,
          last_verified_at: verified ? nowIso : null,
        },
        { onConflict: "company_id" }
      )
      .select("id, api_username_masked, account_id, currency, status, last_verified_at")
      .single()

    if (upsertError || !row) {
      console.error("Failed to save PayHero connection:", upsertError)
      return NextResponse.json(
        { error: "Failed to save your PayHero connection" },
        { status: 500 }
      )
    }

    await audit(admin, {
      companyId: auth.profile.company_id,
      userId: auth.profile.id,
      recordId: row.id,
      action: existing ? "payhero_connection_reconnect" : "payhero_connection_connect",
      new_data: {
        api_username_masked: row.api_username_masked,
        account_id: row.account_id,
        verified,
        timestamp: nowIso,
      },
      request,
    })

    return NextResponse.json({
      success: true,
      verified,
      warning,
      connection: {
        api_username_masked: row.api_username_masked,
        account_id: row.account_id,
        currency: row.currency,
        status: row.status,
        last_verified_at: row.last_verified_at,
      },
    })
  } catch (error) {
    if (error instanceof PayHeroError) {
      const mapped = payHeroErrorResponse(error)
      return NextResponse.json({ error: mapped.message }, { status: mapped.status })
    }
    console.error("PayHero connection POST error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await authenticate(["owner"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const admin = getSupabaseAdmin()
    const { data: existing } = await admin
      .from("payhero_connections")
      .select("id, api_username_masked, account_id")
      .eq("company_id", auth.profile.company_id)
      .maybeSingle()

    if (!existing) {
      return NextResponse.json({ error: "No PayHero connection found" }, { status: 404 })
    }

    const { error: deleteError } = await admin
      .from("payhero_connections")
      .delete()
      .eq("company_id", auth.profile.company_id)

    if (deleteError) {
      console.error("Failed to disconnect PayHero:", deleteError)
      return NextResponse.json({ error: "Failed to disconnect PayHero" }, { status: 500 })
    }

    // Stop all new payments: channels stop being "connected".
    const { error: channelError } = await admin
      .from("payment_channels")
      .update({ status: "disconnected", is_default: false })
      .eq("company_id", auth.profile.company_id)
      .neq("status", "disconnected")

    if (channelError) {
      console.error("Failed to deactivate channels on disconnect:", channelError)
    }

    await audit(admin, {
      companyId: auth.profile.company_id,
      userId: auth.profile.id,
      recordId: existing.id,
      action: "payhero_connection_disconnect",
      new_data: {
        api_username_masked: existing.api_username_masked,
        timestamp: new Date().toISOString(),
      },
      request,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PayHero connection DELETE error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
