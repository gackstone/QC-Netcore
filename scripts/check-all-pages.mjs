// Script to audit and test every single dashboard page with a real authenticated session
const BASE_URL = "http://localhost:3000";

async function runAudit() {
  console.log("=== Starting Page & Dashboard Audit ===");

  // 1. Get CSRF token
  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
  const csrfCookie = csrfRes.headers.get("set-cookie");
  const { csrfToken } = await csrfRes.json();

  // 2. Login as real owner user
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: csrfCookie || "",
    },
    body: JSON.stringify({
      identifier: "owner@pos.quantumcode.co.ke",
      password: "ChangeMe@123!",
      rememberMe: true,
      csrfToken,
    }),
  });

  const authData = await loginRes.json();
  if (!loginRes.ok || !authData.success) {
    console.error("Login failed:", authData);
    process.exit(1);
  }

  const sessionCookies = loginRes.headers.getSetCookie
    ? loginRes.headers.getSetCookie().join("; ")
    : loginRes.headers.get("set-cookie");

  console.log(`Logged in as: ${authData.user.name} (${authData.user.role})`);

  // 3. List of every page to check
  const routes = [
    { name: "Root Landing Page", path: "/" },
    { name: "Canonical Login Page", path: "/login" },
    { name: "Forgot Password Page", path: "/forgot-password" },
    { name: "Reset Password Page", path: "/reset-password" },
    { name: "Verify Email Page", path: "/verify-email" },
    { name: "Dashboard Overview", path: "/dashboard" },
    { name: "POS Terminal", path: "/pos" },
    { name: "Sales History", path: "/sales" },
    { name: "Products Catalog", path: "/products" },
    { name: "Inventory Management", path: "/inventory" },
    { name: "Customers", path: "/customers" },
    { name: "Suppliers", path: "/suppliers" },
    { name: "Purchases", path: "/purchases" },
    { name: "Expenses", path: "/expenses" },
    { name: "Reports & Analytics", path: "/reports" },
    { name: "Staff Users", path: "/users" },
    { name: "Roles & Permissions", path: "/roles" },
    { name: "Store Branches", path: "/branches" },
    { name: "Store Settings", path: "/settings" },
    { name: "Payment Settings", path: "/settings/payments" },
  ];

  console.log("\nTesting page rendering with authenticated session...\n");

  let passedCount = 0;
  for (const route of routes) {
    try {
      const res = await fetch(`${BASE_URL}${route.path}`, {
        headers: { Cookie: sessionCookies },
        redirect: "manual",
      });

      const status = res.status;
      const location = res.headers.get("location");
      const text = await res.text();
      const hasError = text.includes("Application error") || text.includes("Internal Server Error") || text.includes("Unhandled Runtime Error");

      // For / and /login, authenticated users redirect to /dashboard (307)
      const isExpectedRedirect = (route.path === "/" || route.path === "/login") && status === 307;
      const isExpectedOk = status === 200 && !hasError;

      if (isExpectedOk || isExpectedRedirect) {
        passedCount++;
        const info = isExpectedRedirect ? `(Redirects to ${location})` : `(${text.length} bytes)`;
        console.log(`[PASS] ${route.name.padEnd(25)} ${route.path.padEnd(22)} Status: ${status} ${info}`);
      } else {
        console.error(`[FAIL] ${route.name.padEnd(25)} ${route.path.padEnd(22)} Status: ${status} ${location ? `Location: ${location}` : ""} Error detected: ${hasError}`);
      }
    } catch (err) {
      console.error(`[FAIL] ${route.name.padEnd(25)} ${route.path.padEnd(22)} Exception: ${err.message}`);
    }
  }

  console.log(`\nAudit Results: ${passedCount}/${routes.length} pages passed successfully!`);
}

runAudit();
