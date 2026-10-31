import { NextResponse } from "next/server"
import {
  getTransactionFeeSchedule,
  listAccountTransactions,
} from "@/lib/integrations/payhero"
import { authenticate } from "@/lib/payments/route-auth"

// GET /api/payments/payhero/fees
// Two honest sources, clearly distinguished (per brief):
//  - schedule: PayHero's published fee schedule (GET /api/transaction_fees, unauthenticated)
//  - confirmed: fee/charge fields ACTUALLY present on recent provider transactions
// Estimates are never reported as confirmed fees.

const FEE_KEYS = ["fee", "fees", "charge", "provider_fee", "transaction_fee", "cost", "cost_amount"]

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function extractFee(transaction: unknown): number | null {
  if (!transaction || typeof transaction !== "object" || Array.isArray(transaction)) return null
  const record = transaction as Record<string, unknown>
  for (const key of FEE_KEYS) {
    const parsed = toNumber(record[key])
    if (parsed !== null) return parsed
  }
  const nestedRaw = record.charges ?? record.fee_details
  if (nestedRaw && typeof nestedRaw === "object" && !Array.isArray(nestedRaw)) {
    const nested = nestedRaw as Record<string, unknown>
    for (const key of FEE_KEYS) {
      const parsed = toNumber(nested[key])
      if (parsed !== null) return parsed
    }
  }
  return null
}

export async function GET() {
  try {
    const auth = await authenticate(["owner", "admin", "manager"])
    if (auth.error) {
      return NextResponse.json({ error: auth.error.message }, { status: auth.error.status })
    }

    const [scheduleResult, transactionsResult] = await Promise.allSettled([
      getTransactionFeeSchedule(),
      listAccountTransactions(auth.profile.company_id, { limit: 100 }),
    ])

    const schedule =
      scheduleResult.status === "fulfilled"
        ? {
            source: "payhero" as const,
            tiers: scheduleResult.value.tiers,
            fetched_at: scheduleResult.value.fetchedAt,
            message: null,
          }
        : {
            source: "unavailable" as const,
            tiers: [],
            fetched_at: null,
            message:
              "PayHero's fee schedule is unavailable right now. Fees are recorded on your PayHero transactions.",
          }

    let confirmed: {
      available: boolean
      transaction_count: number
      fee_total: number | null
      currency: string
      sampled: number
      message: string | null
    }

    if (transactionsResult.status === "fulfilled") {
      const transactions = transactionsResult.value
      let feeTotal = 0
      let feeCount = 0
      let currency = "KES"
      for (const txn of transactions) {
        const fee = extractFee(txn)
        if (fee !== null) {
          feeCount += 1
          feeTotal += fee
        }
        const txnRecord =
          txn && typeof txn === "object" && !Array.isArray(txn)
            ? (txn as Record<string, unknown>)
            : null
        const txnCurrency = txnRecord?.currency ?? txnRecord?.fee_currency
        if (typeof txnCurrency === "string" && txnCurrency) currency = txnCurrency
      }
      confirmed =
        feeCount > 0
          ? {
              available: true,
              transaction_count: feeCount,
              fee_total: feeTotal,
              currency,
              sampled: transactions.length,
              message: null,
            }
          : {
              available: false,
              transaction_count: 0,
              fee_total: null,
              currency,
              sampled: transactions.length,
              message:
                "PayHero did not expose per-transaction fees in the API response for the sampled transactions.",
            }
    } else {
      confirmed = {
        available: false,
        transaction_count: 0,
        fee_total: null,
        currency: "KES",
        sampled: 0,
        message: "Could not load provider transactions to reconcile fees.",
      }
    }

    return NextResponse.json({ schedule, confirmed })
  } catch (error) {
    console.error("PayHero fees GET error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
