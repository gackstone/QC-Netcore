import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import { registerPaymentChannel } from "@/lib/integrations/payhero"
import { authenticate, payHeroErrorResponse } from "@/lib/payments/route-auth"
import { getClientIp } from "@/lib/auth-security"

// POST /api/payment-channels/register
// Register a payment channel directly with PayHero's channel-registration API
// and save the returned channel identifier against the tenant.
// If PayHero reports an approval/pending state, the channel is stored as
// "pending" — never falsely marked active.

interface RegisterBody {
  channel_type?: string
  display_name?: string
  till_number?: string | null
  paybill_number?: string | null
  account_reference?: string | null
  bank_name?: string | null
  is_default?: boolean
}

function str(value: unknown): string | null {
  if (value === undefined || value === null) return null
  const text = String(value).trim()
  return text || null
}

function resolveStatus(raw: unknown): "connected" | "pending" {
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null
  const candidate = record?.status
  const status = typeof candidate === "string" ? candidate.toLowerCase() : ""
  if (/pend|approv|review|await|verif/.test(status)) return "pending"
  return "connected"
}

export async function POST(request: Request) {
  try {
    const auth = await authenticate(["owner", "admin"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const body: RegisterBody = await request.json()
    const channelType = str(body.channel_type)?.toLowerCase() as
      | "till"
      | "paybill"
      | "bank"
      | null
    const displayName = str(body.display_name)
    const tillNumber = str(body.till_number)
    const paybillNumber = str(body.paybill_number)
    const accountReference = str(body.account_reference)
    const bankName = str(body.bank_name)

    if (!channelType || !["till", "paybill", "bank"].includes(channelType)) {
      return NextResponse.json({ error: "Invalid channel type" }, { status: 400 })
    }
    if (!displayName) {
      return NextResponse.json({ error: "Display name is required" }, { status: 400 })
    }
    if (channelType === "till" && !tillNumber) {
      return NextResponse.json({ error: "Till number is required" }, { status: 400 })
    }
    if (channelType === "paybill" && !paybillNumber) {
      return NextResponse.json({ error: "PayBill number is required" }, { status: 400 })
    }
    if (channelType === "bank" && !bankName) {
      return NextResponse.json({ error: "Bank name is required" }, { status: 400 })
    }

    const admin = getSupabaseAdmin()
    const companyId = auth.profile.company_id

    let registration: { channelId: number; raw: Record<string, unknown> }
    try {
      registration = await registerPaymentChannel(
        {
          channelType,
          displayName,
          tillNumber,
          paybillNumber,
          accountReference,
          bankName,
        },
        companyId
      )
    } catch (error) {
      const mapped = payHeroErrorResponse(error)
      const isPayHeroIssue = mapped.status !== 500
      console.warn("PayHero channel registration failed:", error)
      return NextResponse.json(
        {
          error: isPayHeroIssue
            ? `${mapped.message} — you can import existing channels or enter a Channel ID manually.`
            : "PayHero could not register the channel. Import existing channels or enter a Channel ID manually.",
        },
        { status: isPayHeroIssue ? mapped.status : 502 }
      )
    }

    const payheroChannelId = registration.channelId
    const status = resolveStatus(registration.raw)

    // Duplicate guard: same PayHero channel already recorded for this tenant.
    const { data: existing } = await admin
      .from("payment_channels")
      .select("id, status")
      .eq("company_id", companyId)
      .eq("payhero_channel_id", payheroChannelId)
      .maybeSingle()

    if (existing) {
      const { data: updated } = await admin
        .from("payment_channels")
        .update({
          display_name: displayName,
          channel_type: channelType,
          till_number: tillNumber,
          paybill_number: paybillNumber,
          account_reference: accountReference,
          bank_name: bankName,
          status: existing.status === "disconnected" ? "connected" : existing.status,
          metadata: { payhero_raw: registration.raw },
        })
        .eq("id", existing.id)
        .select()
        .maybeSingle()

      return NextResponse.json({ success: true, alreadyRegistered: true, channel: updated })
    }

    const { data: defaultRow } = await admin
      .from("payment_channels")
      .select("id")
      .eq("company_id", companyId)
      .eq("is_default", true)
      .eq("status", "connected")
      .limit(1)
      .maybeSingle()

    const { data: channel, error: insertError } = await admin
      .from("payment_channels")
      .insert({
        company_id: companyId,
        branch_id: auth.profile.branch_id,
        provider: "payhero",
        channel_type: channelType,
        payhero_channel_id: payheroChannelId,
        display_name: displayName,
        till_number: tillNumber,
        paybill_number: paybillNumber,
        account_reference: accountReference,
        bank_name: bankName,
        status,
        is_default: !defaultRow && status === "connected",
        metadata: { payhero_raw: registration.raw },
      })
      .select()
      .single()

    if (insertError || !channel) {
      console.error("Failed to save registered channel:", insertError)
      return NextResponse.json(
        { error: "Channel registered with PayHero but could not be saved. Use Import Channels to sync." },
        { status: 500 }
      )
    }

    try {
      await admin.from("audit_logs").insert({
        company_id: companyId,
        user_id: auth.profile.id,
        table_name: "payment_channels",
        record_id: channel.id,
        action: "payment_channel_register",
        new_data: {
          payhero_channel_id: payheroChannelId,
          channel_type: channelType,
          status,
        },
        ip_address: getClientIp(request) !== "127.0.0.1" ? getClientIp(request) : null,
      })
    } catch (err) {
      console.warn("audit log insert failed:", err)
    }

    return NextResponse.json({
      success: true,
      status,
      channel,
      message:
        status === "pending"
          ? "Channel submitted — pending provider approval"
          : "Payment channel registered",
    })
  } catch (error) {
    console.error("Payment channel register error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
