#!/usr/bin/env node
/**
 * QC POS — Local Database Setup & Seed Script (npm run db:setup)
 *
 * 1. Checks XAMPP MySQL (127.0.0.1:3306, user: root, password: "", db: qc_pos):
 *    - If XAMPP MySQL is running, creates the `qc_pos` database, tables, and default admin user.
 *    - If XAMPP MySQL is not running, prints clear instructions on starting it from XAMPP Control Panel.
 * 2. Checks Supabase Database / Auth connection (from .env):
 *    - Verifies connectivity and seeds the default store, branch, categories, and default admin/owner user.
 */

import fs from "node:fs"
import path from "node:path"
import net from "node:net"
import { execFileSync, spawn } from "node:child_process"
import { createClient } from "@supabase/supabase-js"
import { startLocalProxyBridge, connectViaSocks5 } from "./local-proxy-bridge.mjs"

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const fullPath = path.resolve(process.cwd(), file)
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, "utf8")
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith("#")) continue
        const eqIdx = trimmed.indexOf("=")
        if (eqIdx === -1) continue
        const key = trimmed.slice(0, eqIdx).trim()
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, "")
        if (!process.env[key]) {
          process.env[key] = val
        }
      }
    }
  }
}

function checkTcpPort(host, port, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    let settled = false
    const done = (result) => {
      if (!settled) {
        settled = true
        socket.destroy()
        resolve(result)
      }
    }
    socket.setTimeout(timeoutMs)
    socket.once("connect", () => done(true))
    socket.once("timeout", () => done(false))
    socket.once("error", () => done(false))
    socket.connect(port, host)
  })
}

async function checkRemoteReachable(host, port) {
  const direct = await checkTcpPort(host, port, 2000)
  if (direct) return true
  try {
    const sock = await connectViaSocks5(host, port)
    sock.destroy()
    return true
  } catch {
    return false
  }
}

async function setupXamppMysql() {
  const host = process.env.DB_HOST || "127.0.0.1"
  const port = Number(process.env.DB_PORT || 3306)
  const user = process.env.DB_USER || "root"
  const password = process.env.DB_PASSWORD || ""
  const dbName = process.env.DB_NAME || "qc_pos"

  console.log(`\n[1/2] Checking XAMPP MySQL at ${host}:${port} (database: "${dbName}", user: "${user}")...`)
  const isMysqlRunning = await checkTcpPort(host, port)

  if (!isMysqlRunning) {
    console.warn(`  [!] XAMPP MySQL is NOT currently running on ${host}:${port}.`)
    console.warn(`      To start XAMPP MySQL on Windows:`)
    console.warn(`        1. Open XAMPP Control Panel (C:\\xampp\\xampp-control.exe)`)
    console.warn(`        2. Click "Start" next to MySQL (Wait until port 3306 turns green)`)
    console.warn(`        3. Re-run: npm run db:setup`)
    return false
  }

  console.log(`  [✓] XAMPP MySQL is running on ${host}:${port}.`)
  const mysqlExeCandidates = [
    "C:\\xampp\\mysql\\bin\\mysql.exe",
    "mysql",
  ]
  const mysqlBin = mysqlExeCandidates.find((c) => c === "mysql" || fs.existsSync(c))
  const sqlFile = path.resolve(process.cwd(), "supabase/mysql-schema.sql")

  if (mysqlBin && fs.existsSync(sqlFile)) {
    try {
      const sqlContent = fs.readFileSync(sqlFile, "utf8")
      const args = [`-h${host}`, `-P${port}`, `-u${user}`]
      if (password) {
        args.push(`-p${password}`)
      }
      execFileSync(mysqlBin, args, {
        input: sqlContent,
        stdio: ["pipe", "pipe", "pipe"],
      })
      console.log(`  [✓] Created MySQL database "${dbName}", tables, and default owner user in XAMPP MySQL!`)
      return true
    } catch (err) {
      console.error(`  [✗] Failed to apply MySQL schema via ${mysqlBin}:`, err.message)
      return false
    }
  }
  return false
}

async function setupSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  console.log(`\n[2/2] Checking Supabase Database & Auth at ${supabaseUrl || "(not configured)"}...`)
  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    supabaseUrl.includes("your_supabase") ||
    serviceRoleKey.includes("your_supabase")
  ) {
    console.error("  [✗] ERROR: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured in .env.")
    console.error("      Copy .env.example to .env and set your database credentials.")
    return false
  }

  let parsedUrl
  try {
    parsedUrl = new URL(supabaseUrl)
  } catch {
    console.error(`  [✗] ERROR: Invalid NEXT_PUBLIC_SUPABASE_URL: ${supabaseUrl}`)
    return false
  }

  const port = parsedUrl.port ? Number(parsedUrl.port) : parsedUrl.protocol === "https:" ? 443 : 80
  const reachable = await checkRemoteReachable(parsedUrl.hostname, port)
  if (!reachable) {
    console.error(`  [✗] ERROR: Database at ${parsedUrl.hostname}:${port} is not reachable.`)
    console.error(`      Please ensure your database server / network connection is active.`)
    return false
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const defaultEmail = process.env.SEED_OWNER_EMAIL || "owner@pos.quantumcode.co.ke"
  const defaultPassword = process.env.SEED_OWNER_PASSWORD || "ChangeMe@123!"
  const companyId = "a0000000-0000-0000-0000-000000000001"
  const branchId = "b0000000-0000-0000-0000-000000000001"

  try {
    // 1. Upsert default company
    const { error: compErr } = await supabaseAdmin.from("companies").upsert(
      {
        id: companyId,
        name: "QC POS Flagship Store",
        email: defaultEmail,
        phone: "+254700000000",
        address: "Kimathi Street, CBD",
        city: "Nairobi",
        country: "Kenya",
        currency: "KES",
        settings: {
          tax_rate: 16.0,
          tax_inclusive: false,
          low_stock_threshold: 10,
        },
      },
      { onConflict: "id" }
    )

    if (compErr) {
      console.error(`  [✗] Database query error: ${compErr.message}`)
      return false
    }

    // 2. Upsert default branch
    await supabaseAdmin.from("branches").upsert(
      {
        id: branchId,
        company_id: companyId,
        name: "Main Branch",
        address: "Kimathi Street, CBD",
        city: "Nairobi",
        phone: "+254700000000",
        email: defaultEmail,
        is_active: true,
      },
      { onConflict: "id" }
    )

    // 3. Ensure default owner exists in Supabase Auth + public.users
    const { data: usersList } = await supabaseAdmin.auth.admin.listUsers()
    const existingAuthUser = usersList?.users?.find(
      (u) => u.email?.toLowerCase() === defaultEmail.toLowerCase()
    )

    let authUserId
    if (existingAuthUser) {
      authUserId = existingAuthUser.id
      await supabaseAdmin.auth.admin.updateUserById(authUserId, {
        password: defaultPassword,
        email_confirm: true,
      })
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: defaultEmail,
        password: defaultPassword,
        email_confirm: true,
        user_metadata: {
          full_name: "Default Store Owner",
          company_id: companyId,
          role: "owner",
        },
      })
      if (createErr) {
        console.error(`  [✗] Failed to create default Auth user: ${createErr.message}`)
        return false
      }
      authUserId = created.user.id
    }

    await supabaseAdmin.from("users").upsert(
      {
        id: authUserId,
        company_id: companyId,
        branch_id: branchId,
        email: defaultEmail,
        full_name: "Default Store Owner",
        phone: "+254700000000",
        role: "owner",
        is_active: true,
      },
      { onConflict: "id" }
    )

    console.log("  [✓] Supabase database verified and default admin user seeded!")
    console.log("\n============================================================")
    console.log("  QC POS Database Setup Complete!")
    console.log("  Local App URL : http://localhost:3000/login")
    console.log(`  Default Email : ${defaultEmail}`)
    console.log(`  Default Pass  : ${defaultPassword}`)
    console.log("============================================================\n")
    return true
  } catch (err) {
    console.error("  [✗] Unexpected error during database setup:", err.message || err)
    return false
  }
}

async function main() {
  // If not yet spawned with --use-env-proxy and local proxy bridge is available, re-invoke with proxy env
  if (!process.env.QC_DB_SETUP_PROXIED) {
    const proxyUrl = await startLocalProxyBridge(10809)
    if (proxyUrl) {
      const child = spawn(
        process.execPath,
        ["--use-env-proxy", path.resolve(process.cwd(), "scripts/db-setup.mjs")],
        {
          stdio: "inherit",
          env: {
            ...process.env,
            QC_DB_SETUP_PROXIED: "1",
            HTTP_PROXY: proxyUrl,
            HTTPS_PROXY: proxyUrl,
            NO_PROXY: "localhost,127.0.0.1",
            NODE_USE_ENV_PROXY: "1",
          },
        }
      )
      child.on("exit", (code) => process.exit(code ?? 0))
      return
    }
  }

  console.log("=== QC POS Database Setup (npm run db:setup) ===")
  loadEnv()
  const mysqlOk = await setupXamppMysql()
  const supabaseOk = await setupSupabase()

  if (!mysqlOk && !supabaseOk) {
    console.error("\n[ERROR] Neither XAMPP MySQL nor Supabase could be reached. Please start your database and re-run `npm run db:setup`.")
    process.exit(1)
  }
  process.exit(0)
}

main()
