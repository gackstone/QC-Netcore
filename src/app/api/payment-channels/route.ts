import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient()

    const { data: { user: caller }, error: authError } = await supabase.auth.getUser()
    if (authError || !caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("company_id")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: channels, error: channelsError } = await supabase
      .from("payment_channels")
      .select("*")
      .eq("company_id", callerProfile.company_id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false })

    if (channelsError) {
      return NextResponse.json({ error: "Failed to fetch payment channels" }, { status: 500 })
    }

    return NextResponse.json({ channels: channels || [] })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const supabase = await createServerSupabaseClient()

    const { data: { user: caller }, error: authError } = await supabase.auth.getUser()
    if (authError || !caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("id, company_id, branch_id, role")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!["owner", "admin"].includes(callerProfile.role)) {
      return NextResponse.json({ error: "Forbidden — only owners and admins can manage payment channels" }, { status: 403 })
    }

    const body = await request.json()
    const { channel_type, payhero_channel_id, display_name, till_number, paybill_number, account_reference, bank_name, is_default } = body

    if (!channel_type || !payhero_channel_id || !display_name) {
      return NextResponse.json(
        { error: "Channel type, PayHero channel ID, and display name are required" },
        { status: 400 }
      )
    }

    if (!["till", "paybill", "bank"].includes(channel_type)) {
      return NextResponse.json({ error: "Invalid channel type" }, { status: 400 })
    }

    if (is_default) {
      await supabaseAdmin
        .from("payment_channels")
        .update({ is_default: false })
        .eq("company_id", callerProfile.company_id)
        .eq("is_default", true)
    }

    const existingCount = await supabaseAdmin
      .from("payment_channels")
      .select("id", { count: "exact", head: true })
      .eq("company_id", callerProfile.company_id)

    const shouldBeDefault = is_default || (existingCount.count ?? 0) === 0

    const { data: channel, error: insertError } = await supabaseAdmin
      .from("payment_channels")
      .insert({
        company_id: callerProfile.company_id,
        branch_id: callerProfile.branch_id,
        provider: "payhero",
        channel_type,
        payhero_channel_id: parseInt(payhero_channel_id),
        display_name,
        till_number: till_number || null,
        paybill_number: paybill_number || null,
        account_reference: account_reference || null,
        bank_name: bank_name || null,
        status: "connected",
        is_default: shouldBeDefault,
      })
      .select()
      .single()

    if (insertError) {
      return NextResponse.json({ error: "Failed to register payment channel" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      status: "connected",
      channelId: channel.id,
      channelType: channel.channel_type,
    })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const supabase = await createServerSupabaseClient()

    const { data: { user: caller }, error: authError } = await supabase.auth.getUser()
    if (authError || !caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("company_id, role")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile || !["owner", "admin"].includes(callerProfile.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = await request.json()
    const { id, is_default, status } = body

    if (!id) {
      return NextResponse.json({ error: "Channel ID is required" }, { status: 400 })
    }

    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("payment_channels")
      .select("id, company_id")
      .eq("id", id)
      .single()

    if (fetchError || !existing || existing.company_id !== callerProfile.company_id) {
      return NextResponse.json({ error: "Payment channel not found" }, { status: 404 })
    }

    if (is_default === true) {
      await supabaseAdmin
        .from("payment_channels")
        .update({ is_default: false })
        .eq("company_id", callerProfile.company_id)
        .eq("is_default", true)
    }

    const updates: Record<string, unknown> = {}
    if (typeof is_default === "boolean") updates.is_default = is_default
    if (status) updates.status = status

    const { error: updateError } = await supabaseAdmin
      .from("payment_channels")
      .update(updates)
      .eq("id", id)

    if (updateError) {
      return NextResponse.json({ error: "Failed to update payment channel" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const supabase = await createServerSupabaseClient()

    const { data: { user: caller }, error: authError } = await supabase.auth.getUser()
    if (authError || !caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: callerProfile, error: profileError } = await supabase
      .from("users")
      .select("company_id, role")
      .eq("id", caller.id)
      .is("deleted_at", null)
      .single()

    if (profileError || !callerProfile || callerProfile.role !== "owner") {
      return NextResponse.json({ error: "Forbidden — only owners can disconnect channels" }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const channelId = searchParams.get("id")

    if (!channelId) {
      return NextResponse.json({ error: "Channel ID is required" }, { status: 400 })
    }

    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("payment_channels")
      .select("id, company_id, is_default")
      .eq("id", channelId)
      .single()

    if (fetchError || !existing || existing.company_id !== callerProfile.company_id) {
      return NextResponse.json({ error: "Payment channel not found" }, { status: 404 })
    }

    const { count: pendingCount } = await supabaseAdmin
      .from("payment_transactions")
      .select("id", { count: "exact", head: true })
      .eq("payment_channel_id", channelId)
      .eq("status", "pending")

    if ((pendingCount ?? 0) > 0) {
      return NextResponse.json(
        { error: "Cannot disconnect channel with pending transactions. Wait for them to complete or fail." },
        { status: 409 }
      )
    }

    const { error: updateError } = await supabaseAdmin
      .from("payment_channels")
      .update({ status: "disconnected", is_default: false })
      .eq("id", channelId)

    if (updateError) {
      return NextResponse.json({ error: "Failed to disconnect payment channel" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
