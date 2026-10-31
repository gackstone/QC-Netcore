import fs from "fs"
import path from "path"

const SRC_DIR = "src"
const FORBIDDEN_PATTERNS = [
  /toast\.error\(\s*(?:err|error)\.message/i,
  /toast\.error\(\s*(?:err|error)\s+instanceof\s+Error\s*\?\s*(?:err|error)\.message/i,
  /toast\.error\(\s*`[^`]*\${(?:err|error)\.message}[^`]*`\s*\)/i,
  /toast\.error\(\s*msg\s*\)/i, // untyped msg leak
]

function scanDirectory(dir, issues = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      scanDirectory(fullPath, issues)
    } else if (/\.(tsx|ts|jsx|js)$/.test(entry.name)) {
      const content = fs.readFileSync(fullPath, "utf8")
      const lines = content.split(/\r?\n/)
      lines.forEach((line, index) => {
        for (const pattern of FORBIDDEN_PATTERNS) {
          if (pattern.test(line)) {
            // Check if it's explicitly sanitized or resolved with resolveClientErrorMessage
            if (!line.includes("resolveClientErrorMessage") && !line.includes("getFriendlyErrorMessage")) {
              issues.push({
                file: fullPath,
                line: index + 1,
                snippet: line.trim(),
              })
            }
          }
        }
      })
    }
  }
  return issues
}

console.log("Scanning codebase for raw error leaks in user notifications...")
const violations = scanDirectory(SRC_DIR)

if (violations.length > 0) {
  console.error(`Found ${violations.length} raw error notification leaks:`)
  violations.forEach((v) => {
    console.error(`  - ${v.file}:${v.line} -> ${v.snippet}`)
  })
  process.exit(1)
} else {
  console.log("Zero raw error message leaks found. All user notifications are friendly!")
  process.exit(0)
}
