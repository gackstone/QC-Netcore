// In-memory sliding-window rate limiter tests (PayHero STK abuse protection)
const { rateLimit, resetRateLimits } = await import("../src/lib/payments/rate-limit.ts");

console.log("\n=============== PAYHERO RATE LIMITER TESTS ===============");

let passed = 0;
let total = 0;

function check(desc, ok) {
  total++;
  if (ok) {
    passed++;
    console.log(`[PASS] ${desc}`);
  } else {
    console.log(`[FAIL] ${desc}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

resetRateLimits();

// 1. Allows up to max
{
  const results = [];
  for (let i = 0; i < 3; i++) {
    results.push(rateLimit("phone:0712345678", { max: 3, windowMs: 60_000 }));
  }
  check("allows exactly max requests within the window", results.every((r) => r.ok));
  check("remaining decrements with each hit", results[2].remaining === 0);
}

// 2. Blocks the request after max
{
  const blocked = rateLimit("phone:0712345678", { max: 3, windowMs: 60_000 });
  check("blocks request once max is reached", blocked.ok === false);
  check("blocked result carries retryAfterSeconds >= 1", blocked.retryAfterSeconds >= 1);
  check("blocked result reports remaining 0", blocked.remaining === 0);
}

// 3. Keys are independent
{
  const other = rateLimit("phone:0799999999", { max: 3, windowMs: 60_000 });
  check("different key has its own window", other.ok === true && other.remaining === 2);
}

// 4. resetRateLimits clears everything
{
  resetRateLimits();
  const after = rateLimit("phone:0712345678", { max: 3, windowMs: 60_000 });
  check("resetRateLimits clears prior hits", after.ok === true && after.remaining === 2);
}

// 5. Window expiry restores allowance (sliding window, short window for test speed)
{
  resetRateLimits();
  rateLimit("expire-test", { max: 2, windowMs: 300 });
  rateLimit("expire-test", { max: 2, windowMs: 300 });
  const during = rateLimit("expire-test", { max: 2, windowMs: 300 });
  check("window full before expiry", during.ok === false);
  await sleep(350);
  const after = rateLimit("expire-test", { max: 2, windowMs: 300 });
  check("window slides — hits expire after windowMs", after.ok === true);
}

// 6. Large max allowance bookkeeping
{
  resetRateLimits();
  let last = null;
  for (let i = 0; i < 20; i++) {
    last = rateLimit("burst", { max: 20, windowMs: 60_000 });
  }
  check("20th request allowed with remaining 0", last.ok === true && last.remaining === 0);
  const blocked = rateLimit("burst", { max: 20, windowMs: 60_000 });
  check("21st request blocked", blocked.ok === false);
}

resetRateLimits();
console.log(`\nResult: ${passed}/${total} tests passed.`);
console.log("===========================================================\n");
if (passed !== total) process.exit(1);
