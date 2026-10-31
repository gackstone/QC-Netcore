import { createClient } from "@supabase/supabase-js"
import { PRICING_PLANS, PricingPlan } from "@/config/business-catalog"
import { initiateStkPush, getTransactionStatus } from "@/lib/integrations/payhero"
import { logTechnicalError } from "@/lib/user-messages"

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export interface SubscriptionRecord {
  id: string
  company_id: string
  plan: "starter" | "standard" | "premium" | "enterprise"
  billing_interval: "monthly" | "annual"
  status: "trialing" | "active" | "past_due" | "canceled" | "expired"
  trial_starts_at: string
  trial_ends_at: string
  current_period_starts_at: string | null
  current_period_ends_at: string | null
  is_complimentary: boolean
  complimentary_reason: string | null
  created_at: string
  updated_at: string
}

export interface SubscriptionSummary {
  subscription: SubscriptionRecord | null
  planDetails: PricingPlan | null
  status: "trialing" | "active" | "past_due" | "expired" | "canceled"
  isComplimentary: boolean
  daysRemaining: number
  isTrial: boolean
  isLocked: boolean
  enforcementMode: "shadow" | "strict"
}

/**
 * Fetch company subscription from DB with safe fallback
 */
export async function getCompanySubscription(
  companyId: string
): Promise<SubscriptionRecord | null> {
  const supabaseAdmin = getSupabaseAdmin()
  try {
    const { data, error } = await supabaseAdmin
      .from("subscriptions")
      .select("*")
      .eq("company_id", companyId)
      .maybeSingle()

    if (error) {
      logTechnicalError("FETCH_SUBSCRIPTION_ERROR", error, { companyId })
      return null
    }

    return (data as SubscriptionRecord) || null
  } catch (err) {
    logTechnicalError("FETCH_SUBSCRIPTION_EXCEPTION", err, { companyId })
    return null
  }
}

/**
 * Check subscription status with Shadow Mode support (BILLING_ENFORCEMENT=off)
 */
export async function getSubscriptionSummary(
  companyId: string
): Promise<SubscriptionSummary> {
  const sub = await getCompanySubscription(companyId)
  const isEnforced = process.env.BILLING_ENFORCEMENT === "on"
  const enforcementMode = isEnforced ? "strict" : "shadow"

  // If no subscription record found (e.g. legacy tenant), treat as complimentary/active in shadow mode
  if (!sub) {
    return {
      subscription: null,
      planDetails: PRICING_PLANS.find((p) => p.id === "standard") || null,
      status: "active",
      isComplimentary: false,
      daysRemaining: 30,
      isTrial: true,
      isLocked: false,
      enforcementMode,
    }
  }

  // Complimentary accounts (e.g. Gift and Gackstone) always have active full access
  if (sub.is_complimentary) {
    return {
      subscription: sub,
      planDetails: PRICING_PLANS.find((p) => p.id === sub.plan) || null,
      status: "active",
      isComplimentary: true,
      daysRemaining: 9999,
      isTrial: false,
      isLocked: false,
      enforcementMode,
    }
  }

  const now = new Date()
  const trialEnd = new Date(sub.trial_ends_at)
  const periodEnd = sub.current_period_ends_at ? new Date(sub.current_period_ends_at) : trialEnd
  const effectiveEnd = sub.status === "active" ? periodEnd : trialEnd

  const diffMs = effectiveEnd.getTime() - now.getTime()
  const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
  const hasExpired = diffMs <= 0

  let computedStatus: "trialing" | "active" | "past_due" | "expired" | "canceled" = sub.status
  if (sub.status === "trialing" && hasExpired) {
    computedStatus = "expired"
  } else if (sub.status === "active" && hasExpired) {
    computedStatus = "past_due"
  }

  // In Shadow Mode, isLocked is ALWAYS false to prevent unexpected production lockouts
  const isLocked = isEnforced && (computedStatus === "expired" || computedStatus === "past_due")

  return {
    subscription: sub,
    planDetails: PRICING_PLANS.find((p) => p.id === sub.plan) || null,
    status: computedStatus,
    isComplimentary: false,
    daysRemaining,
    isTrial: sub.status === "trialing",
    isLocked,
    enforcementMode,
  }
}

/**
 * Initiate PayHero STK Push for Subscription Renewal / Upgrade
 */
export async function initiateSubscriptionPayment(params: {
  companyId: string
  planId: "starter" | "standard" | "premium"
  billingInterval: "monthly" | "annual"
  phoneNumber: string
  channelId?: number
}): Promise<{
  success: boolean
  reference: string
  message: string
}> {
  const plan = PRICING_PLANS.find((p) => p.id === params.planId)
  if (!plan) throw new Error("Invalid subscription plan")

  const amount =
    params.billingInterval === "annual" ? plan.annualPriceKES : plan.monthlyPriceKES
  const externalRef = `SUB-${params.companyId.slice(0, 8)}-${Date.now()}`
  const channelId = params.channelId || Number(process.env.PAYHERO_CHANNEL_ID || 1)

  const supabaseAdmin = getSupabaseAdmin()

  // 1. Record pending payment row
  const { data: paymentRecord, error: paymentError } = await supabaseAdmin
    .from("subscription_payments")
    .insert({
      company_id: params.companyId,
      amount,
      currency: "KES",
      plan: params.planId,
      billing_interval: params.billingInterval,
      payment_method: "mpesa",
      phone_masked: params.phoneNumber.replace(/^(\+?254|0)(\d{3})\d{3}(\d{3})$/, "$1$2***$3"),
      external_reference: externalRef,
      provider: "payhero",
      status: "pending",
    })
    .select()
    .single()

  if (paymentError) {
    logTechnicalError("RECORD_SUBSCRIPTION_PAYMENT_FAILED", paymentError, { params })
  }

  // 2. Trigger STK Push via PayHero client
  try {
    const res = await initiateStkPush(
      channelId,
      amount,
      params.phoneNumber,
      externalRef,
      params.companyId
    )

    return {
      success: true,
      reference: externalRef,
      message: "M-Pesa STK push sent. Please enter your PIN on your phone.",
    }
  } catch (err) {
    logTechnicalError("SUBSCRIPTION_STK_PUSH_FAILED", err, { externalRef, params })
    if (paymentRecord?.id) {
      await supabaseAdmin
        .from("subscription_payments")
        .update({ status: "failed" })
        .eq("id", paymentRecord.id)
    }
    throw err
  }
}

/**
 * Activate subscription after verified payment
 */
export async function activateSubscriptionAfterPayment(
  externalReference: string,
  paymentPayload?: Record<string, unknown>
): Promise<boolean> {
  const supabaseAdmin = getSupabaseAdmin()

  const { data: payment, error: pError } = await supabaseAdmin
    .from("subscription_payments")
    .select("*")
    .eq("external_reference", externalReference)
    .single()

  if (pError || !payment) return false

  const now = new Date()
  const durationDays = payment.billing_interval === "annual" ? 365 : 30
  const nextPeriodEnd = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000)

  // 1. Update payment status
  await supabaseAdmin
    .from("subscription_payments")
    .update({
      status: "completed",
      callback_payload: paymentPayload || null,
      updated_at: now.toISOString(),
    })
    .eq("id", payment.id)

  // 2. Upsert/update subscriptions table
  await supabaseAdmin.from("subscriptions").upsert(
    {
      company_id: payment.company_id,
      plan: payment.plan,
      billing_interval: payment.billing_interval,
      status: "active",
      current_period_starts_at: now.toISOString(),
      current_period_ends_at: nextPeriodEnd.toISOString(),
      updated_at: now.toISOString(),
    },
    { onConflict: "company_id" }
  )

  return true
}
