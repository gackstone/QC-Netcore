import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase/admin"

export async function GET() {
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const { count } = await supabaseAdmin
      .from("users")
      .select("*", { count: "exact", head: true })
      .eq("role", "owner")
      .is("deleted_at", null)

    return NextResponse.json({
      hasOwner: (count ?? 0) > 0,
    })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const supabaseAdmin = getSupabaseAdmin()
  let createdUserId: string | null = null

  try {
    const body = await request.json()
    const { company_name, phone, email, address, city, currency, admin_name, admin_email, admin_password, business_type } = body

    if (!company_name || !admin_name || !admin_email || !admin_password) {
      return NextResponse.json({ error: "Company name, admin name, email, and password are required" }, { status: 400 })
    }

    const sanitizedBusinessType =
      typeof business_type === "string" && business_type.trim().length > 0
        ? business_type.trim().slice(0, 48)
        : null

    const { count } = await supabaseAdmin
      .from("users")
      .select("*", { count: "exact", head: true })
      .eq("role", "owner")
      .is("deleted_at", null)

    if ((count ?? 0) > 0) {
      return NextResponse.json({ error: "An admin account already exists" }, { status: 400 })
    }

    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .insert({
        name: company_name,
        phone: phone || null,
        email: email || null,
        address: address || null,
        city: city || null,
        currency: currency || "KES",
        settings: {
          tax_rate: 16.00,
          tax_inclusive: false,
          low_stock_threshold: 10,
          business_type: sanitizedBusinessType,
        },
      })
      .select()
      .single()

    if (companyError) {
      return NextResponse.json({ error: "Failed to create company" }, { status: 500 })
    }

    const { data: branch, error: branchError } = await supabaseAdmin
      .from("branches")
      .insert({
        company_id: company.id,
        name: "Main Branch",
        phone: phone || null,
        email: email || null,
        address: address || null,
        city: city || null,
        is_active: true,
      })
      .select()
      .single()

    if (branchError) {
      return NextResponse.json({ error: "Failed to create branch" }, { status: 500 })
    }

    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: admin_email,
      password: admin_password,
      email_confirm: true,
    })

    if (authError) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 400 })
    }

    createdUserId = authUser.user.id

    const { error: profileError } = await supabaseAdmin
      .from("users")
      .insert({
        id: authUser.user.id,
        company_id: company.id,
        branch_id: branch.id,
        email: admin_email.toLowerCase(),
        full_name: admin_name,
        role: "owner",
        is_active: true,
      })

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(authUser.user.id)
      createdUserId = null
      return NextResponse.json({ error: "Failed to create admin profile" }, { status: 500 })
    }

    const defaultCategories = [
      { name: "Groceries", description: "Everyday food and household items", sort_order: 1 },
      { name: "Beverages", description: "Drinks, juices, and refreshments", sort_order: 2 },
      { name: "Dairy & Bakery", description: "Milk, bread, and baked goods", sort_order: 3 },
      { name: "Snacks", description: "Chips, biscuits, and confectionery", sort_order: 4 },
      { name: "Personal Care", description: "Toiletries and hygiene products", sort_order: 5 },
      { name: "Cleaning", description: "Detergents and cleaning supplies", sort_order: 6 },
      { name: "Electronics", description: "Phone accessories and gadgets", sort_order: 7 },
      { name: "Stationery", description: "Pens, books, and office supplies", sort_order: 8 },
    ]

    await supabaseAdmin.from("categories").insert(
      defaultCategories.map((c) => ({
        company_id: company.id,
        ...c,
      }))
    )

    const { count: finalOwnerCount } = await supabaseAdmin
      .from("users")
      .select("*", { count: "exact", head: true })
      .eq("role", "owner")
      .is("deleted_at", null)

    if ((finalOwnerCount ?? 0) > 1) {
      if (createdUserId) {
        await supabaseAdmin.from("users").delete().eq("id", createdUserId)
        await supabaseAdmin.auth.admin.deleteUser(createdUserId)
      }
      return NextResponse.json({ error: "Setup already completed by another request" }, { status: 409 })
    }

    return NextResponse.json({ success: true })
  } catch {
    if (createdUserId) {
      await supabaseAdmin.from("users").delete().eq("id", createdUserId)
      await supabaseAdmin.auth.admin.deleteUser(createdUserId)
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
