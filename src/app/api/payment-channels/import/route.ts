import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import { listPaymentChannels } from "@/lib/integrations/payhero"
import { authenticate, payHeroErrorResponse } from "@/lib/payments/route-auth"
import { getClientIp } from "@/lib/auth-security"

// POST /api/payment-channels/import
// Pull the tenant's payment channels from PayHero and sync them into
// payment_channels. Existing rows are left alone (except disconnected rows,
// which are reconnected — used after reconnecting PayHero credentials).

function clean(value: unknown): string | null {
  if (value === undefined || value === null) return null
  const text = String(value).trim()
  return text ? text.slice(0, 120) : null
}

export async function POST(request: Request) {
  try {
    const auth = await authenticate(["owner", "admin"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const remoteChannels = await listPaymentChannels(auth.profile.company_id)

    if (remoteChannels.length === 0) {
      return NextResponse.json({
        success: true,
        imported: 0,
        reconnected: 0,
        message:
          "No payment channels found on your PayHero account. Register one in the PayHero portal or use Add Payment Channel.",
        channels: [],
      })
    }

    const admin = getSupabaseAdmin()
    const companyId = auth.profile.company_id

    const { data: existingRows } = await admin
      .from("payment_channels")
      .select("id, payhero_channel_id, status, is_default")
      .eq("company_id", companyId)

    const existingByRemoteId = new Map<number, NonNullable<typeof existingRows>[number]>()
    for (const row of existingRows || []) {
      existingByRemoteId.set(Number(row.payhero_channel_id), row)
    }

    const hasDefault = (existingRows || []).some((r) => r.is_default && r.status === "connected")

    let imported = 0
    let reconnected = 0
    let isDefaultAvailable = !hasDefault
    const results: Array<{
      payhero_channel_id: number
      action: "imported" | "reconnected" | "exists" | "error"
      channel?: unknown
    }> = []

    for (const info of remoteChannels) {
      const existing = existingByRemoteId.get(info.id)

      if (existing) {
        if (existing.status === "disconnected") {
          await admin
            .from("payment_channels")
            .update({ status: "connected" })
            .eq("id", existing.id)
          reconnected += 1
          results.push({ payhero_channel_id: info.id, action: "reconnected" })
        } else {
          results.push({ payhero_channel_id: info.id, action: "exists" })
        }
        continue
      }

      const raw = info.raw as Record<string, unknown>
      const makeDefault = isDefaultAvailable
      const { data: inserted, error: insertError } = await admin
        .from("payment_channels")
        .insert({
          company_id: companyId,
          branch_id: auth.profile.branch_id,
          provider: "payhero",
          channel_type: info.channelType,
          payhero_channel_id: info.id,
          display_name: info.name.slice(0, 120),
          till_number: clean(raw.till_number ?? raw.till ?? raw.buy_goods),
          paybill_number: clean(raw.paybill_number ?? raw.paybill ?? raw.pay_bill),
          bank_name: clean(raw.bank_name ?? raw.bank),
          account_reference: clean(raw.account_number ?? raw.account_reference ?? raw.reference),
          status: "connected",
          is_default: makeDefault,
          metadata: { payhero_raw: raw },
        })
        .select("id, display_name, channel_type, payhero_channel_id, is_default, status")
        .single()

      if (insertError) {
        console.error("Channel import insert failed:", insertError)
        results.push({ payhero_channel_id: info.id, action: "error" })
        continue
      }

      if (makeDefault) isDefaultAvailable = false
      imported += 1
      results.push({ payhero_channel_id: info.id, action: "imported", channel: inserted })
    }

    try {
      await admin.from("audit_logs").insert({
        company_id: companyId,
        user_id: auth.profile.id,
        table_name: "payment_channels",
        record_id: null,
        action: "payment_channels_import",
        new_data: { imported, reconnected, total_remote: remoteChannels.length },
        ip_address: getClientIp(request) !== "127.0.0.1" ? getClientIp(request) : null,
      })
    } catch (err) {
      console.warn("audit log insert failed:", err)
    }

    return NextResponse.json({
      success: true,
      imported,
      reconnected,
      channels: results,
    })
  } catch (error) {
    const mapped = payHeroErrorResponse(error)
    if (mapped.status !== 500) {
      return NextResponse.json({ error: mapped.message }, { status: mapped.status })
    }
    console.error("Payment channel import error:", error)
    return NextResponse.json({ error: "Failed to import payment channels" }, { status: 500 })
  }
}
