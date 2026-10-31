/**
 * Verification Suite: Suppliers & Systemic Schema Drift
 * Run with: node --test scripts/test-suppliers-schema-drift.mjs
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createClient } from "@supabase/supabase-js"
import { z } from "zod"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, "..")

// Load .env.local or .env if present
for (const envFile of [".env.local", ".env"]) {
  const envPath = path.join(rootDir, envFile)
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const eqIdx = trimmed.indexOf("=")
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim()
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "")
        if (!process.env[key]) process.env[key] = val
      }
    }
  }
}

// Re-create the exact Zod schemas from src/lib/validations.ts to test runtime behavior
const optionalTrimmedString = z
  .string()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined || val === null) return null
    const trimmed = val.trim()
    return trimmed.length > 0 ? trimmed : null
  })

const optionalEmail = z
  .string()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined || val === null) return null
    const trimmed = val.trim()
    return trimmed.length > 0 ? trimmed : null
  })
  .refine(
    (val) => val === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
    "Invalid email address"
  )

const KENYAN_PHONE_REGEX = /^(?:\+?254|0)[17]\d{8}$/

const optionalKenyanPhone = z
  .string()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined || val === null) return null
    const normalized = val.replace(/[\s\-()]/g, "").trim()
    return normalized.length > 0 ? normalized : null
  })
  .refine(
    (val) => val === null || KENYAN_PHONE_REGEX.test(val),
    "Invalid Kenyan phone number (use 07XXXXXXXX, 01XXXXXXXX, or 2547XXXXXXXX)"
  )

const supplierSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required"),
  contact_person: optionalTrimmedString,
  email: optionalEmail,
  phone: optionalKenyanPhone,
  address: optionalTrimmedString,
  city: optionalTrimmedString,
  pin_number: optionalTrimmedString,
  payment_terms: z.coerce
    .number()
    .int("Payment terms must be a whole number of days")
    .min(0, "Payment terms cannot be negative")
    .default(30),
  notes: optionalTrimmedString,
  is_active: z.boolean().default(true),
})

test("1. Migration 017_consolidate_schema_drift.sql is additive, idempotent, and reloads PostgREST cache", () => {
  const migrationPath = path.join(
    rootDir,
    "supabase",
    "migrations",
    "017_consolidate_schema_drift.sql"
  )
  assert.ok(fs.existsSync(migrationPath), "Migration 017 file must exist")
  const sql = fs.readFileSync(migrationPath, "utf8")

  // Must add missing supplier columns idempotently
  assert.match(sql, /ALTER TABLE public\.suppliers/i)
  assert.match(sql, /ADD COLUMN IF NOT EXISTS pin_number TEXT/i)
  assert.match(sql, /ADD COLUMN IF NOT EXISTS current_balance NUMERIC/i)

  // Must add missing branch, company, expense, purchase_items, sales columns
  assert.match(sql, /ALTER TABLE public\.branches/i)
  assert.match(sql, /ALTER TABLE public\.companies/i)
  assert.match(sql, /ALTER TABLE public\.expenses/i)
  assert.match(sql, /ALTER TABLE public\.purchase_items/i)
  assert.match(sql, /ALTER TABLE public\.sales[\s\S]*ADD COLUMN IF NOT EXISTS idempotency_key TEXT/i)

  // Must include PostgREST schema reload
  assert.match(sql, /NOTIFY pgrst,\s*'reload schema';/i)

  // Must NOT contain destructive SQL statements (ignoring comment lines)
  const sqlWithoutComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
  assert.doesNotMatch(sqlWithoutComments, /\bDROP\s+(TABLE|COLUMN|INDEX)\b/i)
  assert.doesNotMatch(sqlWithoutComments, /\bTRUNCATE\b/i)
  assert.doesNotMatch(sqlWithoutComments, /\bDELETE\s+FROM\b/i)
})

test("2. Supplier validation: all fields populated, only required name, empty optional strings, invalid email/phone", () => {
  // Case A: All fields populated
  const full = supplierSchema.safeParse({
    name: "  Brookside Dairy Ltd  ",
    contact_person: "  Jane Wanjiku ",
    email: " orders@brookside.co.ke ",
    phone: "+254 712 345 678",
    address: " Ruiru, Kiambu Road ",
    city: " Nairobi ",
    pin_number: " P051234567A ",
    payment_terms: "45",
    notes: " Deliveries every Tuesday ",
    is_active: true,
  })
  assert.equal(full.success, true)
  assert.equal(full.data.name, "Brookside Dairy Ltd")
  assert.equal(full.data.contact_person, "Jane Wanjiku")
  assert.equal(full.data.email, "orders@brookside.co.ke")
  assert.equal(full.data.phone, "+254712345678")
  assert.equal(full.data.city, "Nairobi")
  assert.equal(full.data.pin_number, "P051234567A")
  assert.equal(full.data.payment_terms, 45)
  assert.equal(full.data.notes, "Deliveries every Tuesday")

  // Case B: Only required name, all optional fields empty string ""
  const onlyName = supplierSchema.safeParse({
    name: "KCC Kenya",
    contact_person: "",
    email: "",
    phone: "",
    address: "   ",
    city: "",
    pin_number: "",
    payment_terms: 30,
    notes: "",
    is_active: true,
  })
  assert.equal(onlyName.success, true, "Empty optional strings must not fail validation")
  assert.equal(onlyName.data.name, "KCC Kenya")
  assert.equal(onlyName.data.contact_person, null)
  assert.equal(onlyName.data.email, null)
  assert.equal(onlyName.data.phone, null)
  assert.equal(onlyName.data.address, null)
  assert.equal(onlyName.data.city, null)
  assert.equal(onlyName.data.pin_number, null)
  assert.equal(onlyName.data.notes, null)
  assert.equal(onlyName.data.payment_terms, 30)

  // Case C: Invalid email rejected
  const badEmail = supplierSchema.safeParse({
    name: "Test Supplier",
    email: "not-an-email",
    payment_terms: 30,
    is_active: true,
  })
  assert.equal(badEmail.success, false)

  // Case D: Invalid Kenyan phone rejected
  const badPhone = supplierSchema.safeParse({
    name: "Test Supplier",
    phone: "12345",
    payment_terms: 30,
    is_active: true,
  })
  assert.equal(badPhone.success, false)

  // Case E: Valid Kenyan phone formats (07..., 01..., 2547..., +2547...)
  for (const validPhone of ["0722112233", "0110112233", "254722112233", "+254722112233"]) {
    const res = supplierSchema.safeParse({
      name: "Phone Test",
      phone: validPhone,
      payment_terms: 14,
      is_active: true,
    })
    assert.equal(res.success, true, `Phone ${validPhone} should be accepted`)
  }
})

test("3. Suppliers page source implements schema-resilient fallback, duplicate check, and structured error logging", () => {
  const suppliersPagePath = path.join(
    rootDir,
    "src",
    "app",
    "(dashboard)",
    "suppliers",
    "page.tsx"
  )
  const content = fs.readFileSync(suppliersPagePath, "utf8")

  // Schema-resilient fallback when PGRST204 / 42703 occurs
  assert.match(content, /isMissingColumnError/)
  assert.match(content, /baseFallbackPayload/)
  assert.match(content, /tax_number:\s*result\.data\.pin_number/)

  // Duplicate supplier name check & 23505 handling
  assert.match(content, /A supplier with this name already exists/)

  // Structured console.error with PostgREST error fields
  assert.match(content, /code:\s*error\.code/)
  assert.match(content, /details:\s*error\.details/)
  assert.match(content, /hint:\s*error\.hint/)
})

test("4. Systemic schema drift fixes applied across entity pages", () => {
  const expensesContent = fs.readFileSync(
    path.join(rootDir, "src", "app", "(dashboard)", "expenses", "page.tsx"),
    "utf8"
  )
  assert.match(expensesContent, /user_id:\s*user\.id/)
  assert.match(expensesContent, /isMissingColumnError/)

  const branchesContent = fs.readFileSync(
    path.join(rootDir, "src", "app", "(dashboard)", "branches", "page.tsx"),
    "utf8"
  )
  assert.match(branchesContent, /\(b\.code \|\| ""\)\.toLowerCase\(\)/)
  assert.match(branchesContent, /isMissingColumnError/)

  const purchasesContent = fs.readFileSync(
    path.join(rootDir, "src", "app", "(dashboard)", "purchases", "page.tsx"),
    "utf8"
  )
  assert.match(purchasesContent, /company_id:\s*companyId/)
  assert.match(purchasesContent, /received_qty:\s*0/)

  const settingsContent = fs.readFileSync(
    path.join(rootDir, "src", "app", "(dashboard)", "settings", "page.tsx"),
    "utf8"
  )
  assert.match(settingsContent, /isMissingColumnError/)
  assert.match(settingsContent, /settings:\s*mergedSettings/)

  const pendingSaleContent = fs.readFileSync(
    path.join(rootDir, "src", "app", "api", "pos", "pending-sale", "route.ts"),
    "utf8"
  )
  assert.match(pendingSaleContent, /isMissingColumnError/)
})

test("5. Live Supabase E2E: create supplier (all fields & only required name), verify fallback/persistence, cleanup", async (t) => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    t.skip("Supabase credentials not configured in environment")
    return
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Find a valid company_id
  const { data: company, error: compErr } = await admin
    .from("companies")
    .select("id")
    .limit(1)
    .maybeSingle()

  if (compErr || !company) {
    t.skip(`Could not query companies from Supabase: ${compErr?.message || "no company"}`)
    return
  }

  const createdIds = []
  try {
    const parsedAll = supplierSchema.parse({
      name: `Test Supplier All Fields ${Date.now()}`,
      contact_person: "John Kamau",
      email: "kamau@example.co.ke",
      phone: "0712345678",
      address: "Industrial Area, Lusaka Rd",
      city: "Nairobi",
      pin_number: "P051122334Q",
      payment_terms: 45,
      notes: "Automated schema drift test",
      is_active: true,
    })

    // Simulate the exact insert + fallback logic from src/app/(dashboard)/suppliers/page.tsx
    const fullPayload = {
      ...parsedAll,
      tax_number: parsedAll.pin_number,
      company_id: company.id,
      current_balance: 0,
    }
    const baseFallbackPayload = {
      company_id: company.id,
      name: parsedAll.name,
      contact_person: parsedAll.contact_person,
      email: parsedAll.email,
      phone: parsedAll.phone,
      address: parsedAll.address,
      city: parsedAll.city,
      tax_number: parsedAll.pin_number,
      payment_terms: String(parsedAll.payment_terms ?? 30),
      notes: parsedAll.notes,
      is_active: parsedAll.is_active,
    }

    let { data: inserted1, error: err1 } = await admin
      .from("suppliers")
      .insert(fullPayload)
      .select("*")
      .single()

    if (
      err1 &&
      (err1.code === "PGRST204" ||
        err1.code === "42703" ||
        /schema cache|column .* does not exist/i.test(err1.message || ""))
    ) {
      const retry = await admin
        .from("suppliers")
        .insert(baseFallbackPayload)
        .select("*")
        .single()
      inserted1 = retry.data
      err1 = retry.error
    }

    assert.equal(err1, null, `Expected supplier insert to succeed, got: ${JSON.stringify(err1)}`)
    assert.ok(inserted1?.id, "Inserted supplier must have an ID")
    createdIds.push(inserted1.id)
    assert.equal(inserted1.name, parsedAll.name)
    assert.equal(inserted1.city, "Nairobi")
    assert.equal(
      inserted1.pin_number ?? inserted1.tax_number,
      "P051122334Q",
      "PIN number must be persisted in pin_number or tax_number"
    )

    // Test Case 2: Only required name + empty optional strings
    const parsedMin = supplierSchema.parse({
      name: `Test Supplier Minimal ${Date.now()}`,
      contact_person: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      pin_number: "",
      payment_terms: 30,
      notes: "",
      is_active: true,
    })

    const minFallback = {
      company_id: company.id,
      name: parsedMin.name,
      contact_person: parsedMin.contact_person,
      email: parsedMin.email,
      phone: parsedMin.phone,
      address: parsedMin.address,
      city: parsedMin.city,
      tax_number: parsedMin.pin_number,
      payment_terms: String(parsedMin.payment_terms ?? 30),
      notes: parsedMin.notes,
      is_active: parsedMin.is_active,
    }

    let { data: inserted2, error: err2 } = await admin
      .from("suppliers")
      .insert({
        ...parsedMin,
        tax_number: parsedMin.pin_number,
        company_id: company.id,
        current_balance: 0,
      })
      .select("*")
      .single()

    if (
      err2 &&
      (err2.code === "PGRST204" ||
        err2.code === "42703" ||
        /schema cache|column .* does not exist/i.test(err2.message || ""))
    ) {
      const retry = await admin
        .from("suppliers")
        .insert(minFallback)
        .select("*")
        .single()
      inserted2 = retry.data
      err2 = retry.error
    }

    assert.equal(err2, null, `Minimal supplier insert failed: ${JSON.stringify(err2)}`)
    assert.ok(inserted2?.id)
    createdIds.push(inserted2.id)
    assert.equal(inserted2.email, null)
    assert.equal(inserted2.phone, null)
  } finally {
    if (createdIds.length > 0) {
      await admin.from("suppliers").delete().in("id", createdIds)
    }
  }
})
