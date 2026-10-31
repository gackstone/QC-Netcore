import { NextResponse } from "next/server"
import { getServiceWallet } from "@/lib/integrations/payhero"
import { authenticate, payHeroErrorResponse } from "@/lib/payments/route-auth"

// GET /api/payments/payhero/wallet — actual PayHero service wallet balance.
// Low-balance threshold: PAYHERO_WALLET_LOW_BALANCE_THRESHOLD (default 1000 KES).

export async function GET() {
  try {
    const auth = await authenticate(["owner", "admin", "manager"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const wallet = await getServiceWallet(auth.profile.company_id)

    const thresholdRaw = Number(process.env.PAYHERO_WALLET_LOW_BALANCE_THRESHOLD)
    const lowBalanceThreshold =
      Number.isFinite(thresholdRaw) && thresholdRaw > 0 ? thresholdRaw : 1000
    const lowBalance = wallet.balance !== null && wallet.balance < lowBalanceThreshold

    return NextResponse.json({
      account_id: wallet.accountId,
      currency: wallet.currency,
      balance: wallet.balance,
      low_balance: lowBalance,
      low_balance_threshold: lowBalanceThreshold,
      refreshed_at: new Date().toISOString(),
    })
  } catch (error) {
    const mapped = payHeroErrorResponse(error)
    if (mapped.status !== 500) {
      return NextResponse.json({ error: mapped.message }, { status: mapped.status })
    }
    console.error("PayHero wallet GET error:", error)
    return NextResponse.json({ error: "Failed to load wallet balance" }, { status: 500 })
  }
}
