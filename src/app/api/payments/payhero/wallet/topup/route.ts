import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import {
  topUpWallet,
  getTransactionStatus,
  generateTopupReference,
  PayHeroError,
} from "@/lib/integrations/payhero"
import { formatPhoneNumber } from "@/lib/integrations/mpesa"
import { rateLimit } from "@/lib/payments/rate-limit"
import { authenticate, payHeroErrorResponse } from "@/lib/payments/route-auth"

// Wallet top-up (M-Pesa STK push that funds the PayHero service wallet).
// POST — initiate (duplicate-safe, rate-limited, never claims success early)
// GET  — poll confirmation via PayHero transaction-status
//
// Success is ONLY reported when PayHero confirms — never on initiation.

const MIN_AMOUNT = 1
const MAX_AMOUNT = 1_000_000
const PENDING_BLOCK_MS = 5 * 60_000 // a pending top-up blocks new ones
const RECENT_BLOCK_MS = 60_000 // any recent top-up blocks repeated clicks
const STALE_PENDING_MS = 10 * 60_000 // older pending rows are expired

function maskPhone(phone: string): string {
  if (phone.length <= 7) return "****"
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`
}

export async function POST(request: Request) {
  try {
    const auth = await authenticate(["owner", "admin"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const body = await request.json()
    const amount = body.amount
    const phoneRaw = typeof body.phone_number === "string" ? body.phone_number.trim() : ""

    if (typeof amount !== "number" || !Number.isFinite(amount)) {
      return NextResponse.json({ error: "Amount must be a number" }, { status: 400 })
    }
    if (amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
      return NextResponse.json(
        { error: `Amount must be between ${MIN_AMOUNT} and ${MAX_AMOUNT.toLocaleString()} KES` },
        { status: 400 }
      )
    }

    let phone: string
    try {
      phone = formatPhoneNumber(phoneRaw)
    } catch {
      return NextResponse.json(
        { error: "Invalid phone number. Use format 07XXXXXXXX or +254XXXXXXXXX" },
        { status: 400 }
      )
    }

    const phoneLimit = rateLimit(
      `topup-phone:${auth.profile.company_id}:${phone}`,
      { max: 3, windowMs: 60_000 }
    )
    if (!phoneLimit.ok) {
      return NextResponse.json(
        { error: `Too many top-up attempts. Please wait ${phoneLimit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { "Retry-After": String(phoneLimit.retryAfterSeconds) } }
      )
    }

    const companyLimit = rateLimit(`topup-company:${auth.profile.company_id}`, {
      max: 10,
      windowMs: 60_000,
    })
    if (!companyLimit.ok) {
      return NextResponse.json(
        { error: `Too many top-up attempts right now. Please wait ${companyLimit.retryAfterSeconds} seconds.` },
        { status: 429, headers: { "Retry-After": String(companyLimit.retryAfterSeconds) } }
      )
    }

    const admin = getSupabaseAdmin()

    // --- Duplicate / repeated-click protection -----------------------------
    const { data: recentRows } = await admin
      .from("wallet_topup_requests")
      .select("id, status, created_at")
      .eq("company_id", auth.profile.company_id)
      .order("created_at", { ascending: false })
      .limit(5)

    const now = Date.now()
    for (const row of recentRows || []) {
      const age = now - new Date(row.created_at).getTime()

      if (row.status === "pending") {
        if (age < PENDING_BLOCK_MS) {
          return NextResponse.json(
            {
              error: "A wallet top-up is already awaiting confirmation.",
              topup_id: row.id,
            },
            { status: 409 }
          )
        }
        if (age >= STALE_PENDING_MS) {
          await admin
            .from("wallet_topup_requests")
            .update({
              status: "expired",
              result_description: "Timed out awaiting confirmation",
              failed_at: new Date().toISOString(),
            })
            .eq("id", row.id)
            .eq("status", "pending")
        }
      } else if (age < RECENT_BLOCK_MS) {
        return NextResponse.json(
          {
            error: "A top-up was just processed. Check the wallet balance before retrying.",
            topup_id: row.id,
          },
          { status: 409 }
        )
      }
    }

    const reference = generateTopupReference(auth.profile.company_id)

    const { data: topup, error: insertError } = await admin
      .from("wallet_topup_requests")
      .insert({
        company_id: auth.profile.company_id,
        user_id: auth.profile.id,
        amount,
        phone_number: maskPhone(phone),
        reference,
        status: "pending",
      })
      .select("id, reference, amount, status, created_at")
      .single()

    if (insertError || !topup) {
      console.error("Failed to record top-up request:", insertError)
      return NextResponse.json({ error: "Failed to record top-up request" }, { status: 500 })
    }

    // --- Initiate at PayHero ----------------------------------------------
    try {
      const result = await topUpWallet(
        { amount, phoneNumber: phone, reference },
        auth.profile.company_id
      )

      const failedStatus =
        typeof result.status === "string" && /fail|error|reject/i.test(result.status)

      const updatePayload: Record<string, unknown> = {
        payhero_reference: result.reference,
        checkout_request_id: result.checkoutRequestId,
      }
      if (failedStatus) {
        updatePayload.status = "failed"
        updatePayload.result_description = result.status
        updatePayload.failed_at = new Date().toISOString()
      }

      const { data: updated } = await admin
        .from("wallet_topup_requests")
        .update(updatePayload)
        .eq("id", topup.id)
        .select("id, reference, payhero_reference, checkout_request_id, status")
        .single()

      if (failedStatus) {
        return NextResponse.json(
          { error: "PayHero rejected the top-up request", topup: updated },
          { status: 502 }
        )
      }

      return NextResponse.json({
        success: true,
        topup: updated,
        message: "STK Push sent — authorize the payment on your phone",
      })
    } catch (error) {
      const safeMessage =
        error instanceof PayHeroError
          ? error.message
          : "Payment provider request failed"
      await admin
        .from("wallet_topup_requests")
        .update({
          status: "failed",
          result_description: safeMessage,
          failed_at: new Date().toISOString(),
        })
        .eq("id", topup.id)
        .eq("status", "pending")

      if (error instanceof PayHeroError) {
        const mapped = payHeroErrorResponse(error)
        return NextResponse.json({ error: mapped.message }, { status: mapped.status })
      }
      console.error("Wallet top-up initiation failed:", error)
      return NextResponse.json({ error: safeMessage }, { status: 502 })
    }
  } catch (error) {
    console.error("Wallet top-up POST error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function GET(request: Request) {
  try {
    const auth = await authenticate(["owner", "admin", "manager"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    const admin = getSupabaseAdmin()

    // No id → return recent top-up history (table is API-only, RLS deny-all).
    if (!id) {
      const { data: topups } = await admin
        .from("wallet_topup_requests")
        .select("id, amount, phone_number, reference, payhero_reference, status, result_description, completed_at, failed_at, created_at")
        .eq("company_id", auth.profile.company_id)
        .order("created_at", { ascending: false })
        .limit(10)
      return NextResponse.json({ topups: topups || [] })
    }

    const { data: topup, error: fetchError } = await admin
      .from("wallet_topup_requests")
      .select("id, company_id, amount, phone_number, reference, payhero_reference, checkout_request_id, status, result_description, completed_at, failed_at, created_at")
      .eq("id", id)
      .single()

    if (fetchError || !topup) {
      return NextResponse.json({ error: "Top-up not found" }, { status: 404 })
    }
    if (topup.company_id !== auth.profile.company_id) {
      return NextResponse.json({ error: "Top-up not found" }, { status: 404 })
    }

    if (topup.status === "pending" && topup.payhero_reference) {
      try {
        const payheroStatus = await getTransactionStatus(
          topup.payhero_reference,
          auth.profile.company_id
        )

        if (payheroStatus?.status === "SUCCESS") {
          const { data: updated } = await admin
            .from("wallet_topup_requests")
            .update({
              status: "completed",
              result_description: "Wallet top-up confirmed",
              completed_at: new Date().toISOString(),
            })
            .eq("id", topup.id)
            .eq("status", "pending")
            .select("id, status, result_description, completed_at")
            .maybeSingle()

          return NextResponse.json({ topup: updated || { ...topup, status: "completed" } })
        }

        if (payheroStatus?.status === "FAILED") {
          const { data: updated } = await admin
            .from("wallet_topup_requests")
            .update({
              status: "failed",
              result_description: "Top-up failed",
              failed_at: new Date().toISOString(),
            })
            .eq("id", topup.id)
            .eq("status", "pending")
            .select("id, status, result_description, failed_at")
            .maybeSingle()

          return NextResponse.json({ topup: updated || { ...topup, status: "failed" } })
        }
      } catch {
        // Provider unreachable — report current DB status; client keeps polling.
      }
    }

    return NextResponse.json({
      topup: {
        id: topup.id,
        status: topup.status,
        amount: topup.amount,
        reference: topup.reference,
        payhero_reference: topup.payhero_reference,
        result_description: topup.result_description,
        completed_at: topup.completed_at,
        failed_at: topup.failed_at,
        created_at: topup.created_at,
      },
    })
  } catch (error) {
    console.error("Wallet top-up GET error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
