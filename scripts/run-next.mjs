#!/usr/bin/env node
/**
 * Cross-platform (Windows Command Prompt / PowerShell / Linux / macOS) Next.js runner.
 * - Sets NODE_ENV and PORT automatically without requiring Linux shell syntax.
 * - Automatically starts the local HTTP->SOCKS5 proxy bridge if the 192.168.43.1:1080
 *   Wi-Fi bridge is active so Node.js server routes & middleware reach Supabase seamlessly.
 */
import { spawn } from "node:child_process"
import path from "node:path"
import fs from "node:fs"
import { startLocalProxyBridge } from "./local-proxy-bridge.mjs"

const args = process.argv.slice(2)
const subcommand = args[0] || "dev"

const nextBin = path.resolve(process.cwd(), "node_modules/next/dist/bin/next")

if (!fs.existsSync(nextBin)) {
  console.error("\n[ERROR] Next.js binary not found at node_modules/next/dist/bin/next.")
  console.error("        Please run: npm install\n")
  process.exit(1)
}

async function run() {
  const proxyUrl = await startLocalProxyBridge(10809)

  const env = {
    ...process.env,
    NODE_ENV: subcommand === "dev" ? "development" : "production",
    PORT: process.env.PORT || "3000",
  }

  if (proxyUrl) {
    env.HTTP_PROXY = proxyUrl
    env.HTTPS_PROXY = proxyUrl
    env.NO_PROXY = "localhost,127.0.0.1"
    env.NODE_USE_ENV_PROXY = "1"
  }

  if (subcommand === "dev") {
    console.log("============================================================")
    console.log("  Starting QC POS Local Development Server")
    console.log(`  Local URL   : http://localhost:${env.PORT}`)
    console.log(`  Sign In URL : http://localhost:${env.PORT}/login`)
    if (proxyUrl) {
      console.log(`  Proxy Bridge: ${proxyUrl} -> 192.168.43.1:1080`)
    }
    console.log("============================================================")
  }

  const childArgs = proxyUrl
    ? ["--use-env-proxy", nextBin, ...args]
    : [nextBin, ...args]

  const child = spawn(process.execPath, childArgs, {
    stdio: "inherit",
    env,
  })

  child.on("exit", (code) => {
    process.exit(code ?? 0)
  })
}

run()
