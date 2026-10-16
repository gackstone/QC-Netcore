// Open-redirect test suite
import { getSafeRedirectUrl } from "../src/lib/supabase/middleware.ts";

const testCases = [
  { input: "https://evil.com", expected: "/dashboard", desc: "External https URL" },
  { input: "http://evil.com", expected: "/dashboard", desc: "External http URL" },
  { input: "//evil.com", expected: "/dashboard", desc: "Protocol-relative URL //evil.com" },
  { input: "/\\evil.com", expected: "/dashboard", desc: "Backslash attack /\\evil.com" },
  { input: "\\evil.com", expected: "/dashboard", desc: "Direct backslash" },
  { input: "/%2f/evil.com", expected: "/dashboard", desc: "Encoded slash attack" },
  { input: "%2F%2Fevil.com", expected: "/dashboard", desc: "Fully encoded double slash" },
  { input: "javascript:alert(1)", expected: "/dashboard", desc: "javascript: protocol" },
  { input: "/login", expected: "/dashboard", desc: "Redirect to /login disallowed" },
  { input: "/", expected: "/dashboard", desc: "Redirect to / disallowed" },
  { input: "/sales", expected: "/sales", desc: "Valid internal route /sales" },
  { input: "/dashboard", expected: "/dashboard", desc: "Valid internal route /dashboard" },
  { input: "/reports/daily", expected: "/reports/daily", desc: "Valid nested route /reports/daily" },
  { input: "/pos?tab=recent", expected: "/pos?tab=recent", desc: "Valid internal route with query params" },
];

console.log("\n================ OPEN-REDIRECT PROTECTION TESTS ================");
let passed = 0;
for (const tc of testCases) {
  const result = getSafeRedirectUrl(tc.input, "/dashboard");
  const isMatch = result === tc.expected;
  if (isMatch) passed++;
  console.log(`[${isMatch ? "PASS" : "FAIL"}] ${tc.desc}: Input "${tc.input}" -> Result "${result}" (Expected "${tc.expected}")`);
}
console.log(`\nResult: ${passed}/${testCases.length} tests passed.`);
console.log("=================================================================\n");
if (passed !== testCases.length) process.exit(1);
