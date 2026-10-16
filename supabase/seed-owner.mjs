#!/usr/bin/env node
/**
 * Seed Script: Creates the default merchant store and owner account
 * whose password must be changed on first login.
 *
 * Usage:
 *   node supabase/seed-owner.mjs
 */

import { createClient } from "@supabase/supabase-js"
import crypto from "node:crypto"

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error("Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.")
  process.exit(1)
}

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const DEFAULT_OWNER_EMAIL = process.env.SEED_OWNER_EMAIL || "owner@pos.quantumcode.co.ke"
const DEFAULT_OWNER_PASSWORD = process.env.SEED_OWNER_PASSWORD || "ChangeMe@123!"
const DEFAULT_STORE_NAME = process.env.SEED_STORE_NAME || "QC POS Main Store"

function hashPasswordScrypt(password) {
  const salt = crypto.randomBytes(16).toString("hex")
  const derived = crypto.scryptSync(password, salt, 64).toString("hex")
  return `scrypt$${salt}$${derived}`
}

async function seedDefaultOwner() {
  console.log(`Seeding default owner (${DEFAULT_OWNER_EMAIL})...`)

  // 1. Check if owner already exists
  const { data: existingUser } = await supabaseAdmin
    .from("users")
    .select("id, email")
    .eq("email", DEFAULT_OWNER_EMAIL)
    .maybeSingle()

  if (existingUser) {
    console.log(`Default owner already exists (${existingUser.email}). Updating must_change_password = true.`)
    await supabaseAdmin
      .from("users")
      .update({ must_change_password: true, status: "active", is_active: true })
      .eq("id", existingUser.id)
    return
  }

  // 2. Create Merchant Store (Company)
  const { data: company, error: companyErr } = await supabaseAdmin
    .from("companies")
    .upsert(
      {
        name: DEFAULT_STORE_NAME,
        phone: "+254 700 000 000",
        email: DEFAULT_OWNER_EMAIL,
        city: "Nairobi",
        country: "Kenya",
        currency: "KES",
        settings: { tax_rate: 16, tax_inclusive: false, low_stock_threshold: 10 },
      },
      { onConflict: "name" }
    )
    .select()
    .single()

  if (companyErr) throw companyErr

  // 3. Create Main Branch
  const { data: branch, error: branchErr } = await supabaseAdmin
    .from("branches")
    .upsert(
      {
        company_id: company.id,
        name: "Main Branch",
        phone: "+254 700 000 000",
        email: DEFAULT_OWNER_EMAIL,
        city: "Nairobi",
        is_active: true,
      },
      { onConflict: "company_id,name" }
    )
    .select()
    .single()

  if (branchErr) throw branchErr

  // 4. Create Supabase Auth user (hashes password with bcrypt)
  const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
    email: DEFAULT_OWNER_EMAIL,
    password: DEFAULT_OWNER_PASSWORD,
    email_confirm: true,
    user_metadata: {
      full_name: "Default Store Owner",
      must_change_password: true,
    },
  })

  if (authErr) throw authErr

  // 5. Create public.users profile with must_change_password = true
  const passwordHash = hashPasswordScrypt(DEFAULT_OWNER_PASSWORD)
  const { error: profileErr } = await supabaseAdmin.from("users").insert({
    id: authData.user.id,
    company_id: company.id,
    branch_id: branch.id,
    email: DEFAULT_OWNER_EMAIL,
    username: "owner",
    full_name: "Default Store Owner",
    phone: "+254 700 000 000",
    password_hash: passwordHash,
    role: "owner",
    status: "active",
    is_active: true,
    email_verified_at: new Date().toISOString(),
    must_change_password: true,
  })

  if (profileErr) {
    await supabaseAdmin.auth.admin.deleteUser(authData.user.id)
    throw profileErr
  }

  console.log("Default owner created successfully!")
  console.log(`Email:    ${DEFAULT_OWNER_EMAIL}`)
  console.log(`Username: owner`)
  console.log(`Password: ${DEFAULT_OWNER_PASSWORD} (Must be changed on first login)`)
}

seedDefaultOwner().catch((err) => {
  console.error("Failed to seed default owner:", err.message || err)
  process.exit(1)
})
