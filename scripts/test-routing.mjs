// Test script for public-to-private routing verification
const BASE_URL = "http://localhost:3000";

async function testRoute(name, path, options = {}) {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      redirect: options.manualRedirect ? "manual" : "follow",
      headers: options.headers || {},
    });

    const status = res.status;
    const location = res.headers.get("location");
    let text = "";
    try {
      text = await res.text();
    } catch {}

    return {
      name,
      path,
      status,
      location,
      ok: options.expectedStatus ? status === options.expectedStatus : res.ok,
      bodyPreview: text.slice(0, 150).replace(/\s+/g, " "),
      text,
    };
  } catch (err) {
    return {
      name,
      path,
      error: err.message,
      ok: false,
    };
  }
}

async function runTests() {
  console.log("Waiting 3s for Next.js to warm up...");
  await new Promise((r) => setTimeout(r, 3000));

  console.log("\n=================== ROUTING TEST SUITE ===================");

  // 1. Landing Page
  const t1 = await testRoute("1. Landing page at /", "/");
  const t1Passed = t1.status === 200 && (t1.text.includes("Sign In") || t1.text.includes("Quantum"));
  console.log(`[${t1Passed ? "PASS" : "FAIL"}] Landing Page: Status ${t1.status}, contains landing content: ${t1Passed}`);

  // 2. Canonical /login
  const t2 = await testRoute("2. Canonical /login page", "/login");
  const t2Passed = t2.status === 200 && t2.text.includes("Sign In");
  console.log(`[${t2Passed ? "PASS" : "FAIL"}] Canonical /login: Status ${t2.status}, contains AuthPortal: ${t2Passed}`);

  // 3. /login?mode=signup
  const t3 = await testRoute("3. /login?mode=signup", "/login?mode=signup");
  const t3Passed = t3.status === 200 && (t3.text.includes("Store") || t3.text.includes("Sign"));
  console.log(`[${t3Passed ? "PASS" : "FAIL"}] /login?mode=signup: Status ${t3.status}`);

  // 4. Protected route /dashboard without auth
  const t4 = await testRoute("4. Protected /dashboard unauthenticated", "/dashboard", { manualRedirect: true });
  const t4Passed = (t4.status === 307 || t4.status === 302) && t4.location && t4.location.includes("/login");
  console.log(`[${t4Passed ? "PASS" : "FAIL"}] Protected /dashboard redirect: Status ${t4.status}, Location: ${t4.location}`);

  // 5. Protected route /sales without auth
  const t5 = await testRoute("5. Protected /sales unauthenticated", "/sales", { manualRedirect: true });
  const t5Passed = (t5.status === 307 || t5.status === 302) && t5.location && t5.location.includes("next=%2Fsales");
  console.log(`[${t5Passed ? "PASS" : "FAIL"}] Protected /sales redirect: Status ${t5.status}, Location: ${t5.location}`);

  // 6. next.config redirect: /signin -> /login
  const t6 = await testRoute("6. Redirect /signin -> /login", "/signin", { manualRedirect: true });
  const t6Passed = (t6.status === 308 || t6.status === 307) && t6.location === "/login";
  console.log(`[${t6Passed ? "PASS" : "FAIL"}] /signin redirect: Status ${t6.status}, Location: ${t6.location}`);

  // 7. next.config redirect: /signup -> /login?mode=signup
  const t7 = await testRoute("7. Redirect /signup -> /login?mode=signup", "/signup", { manualRedirect: true });
  const t7Passed = (t7.status === 308 || t7.status === 307) && t7.location === "/login?mode=signup";
  console.log(`[${t7Passed ? "PASS" : "FAIL"}] /signup redirect: Status ${t7.status}, Location: ${t7.location}`);

  // 8. Private API unauthenticated -> 401
  const t8 = await testRoute("8. Private API /api/users", "/api/users");
  const t8Passed = t8.status === 401;
  console.log(`[${t8Passed ? "PASS" : "FAIL"}] Private API protection: Status ${t8.status}`);

  // 9. Public API CSRF
  const t9 = await testRoute("9. Public API /api/auth/csrf", "/api/auth/csrf");
  const t9Passed = t9.status === 200 && t9.text.includes("csrfToken");
  console.log(`[${t9Passed ? "PASS" : "FAIL"}] Public CSRF endpoint: Status ${t9.status}, Has CSRF: ${t9Passed}`);

  // 10. Custom branded 404 page
  const t10 = await testRoute("10. Custom 404 page", "/bad-route-not-found-xyz");
  const t10Passed = t10.status === 404 && (t10.text.includes("Page Not Found") || t10.text.includes("Go to Home"));
  console.log(`[${t10Passed ? "PASS" : "FAIL"}] Custom 404: Status ${t10.status}, Branded content: ${t10Passed}`);

  console.log("==========================================================\n");
}

runTests();
