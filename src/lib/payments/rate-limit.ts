// In-memory sliding-window rate limiter.
// Suitable for the single-container Coolify deployment (one Node process).
// Not distributed — if the app is scaled horizontally, move to a shared store.

interface Window {
  hits: number[]
}

const store = new Map<string, Window>()
const MAX_KEYS = 10_000

export interface RateLimitResult {
  ok: boolean
  remaining: number
  retryAfterSeconds: number
}

export function rateLimit(
  key: string,
  options: { max: number; windowMs: number }
): RateLimitResult {
  const now = Date.now()
  const { max, windowMs } = options

  // Opportunistic cleanup to keep the map bounded
  if (store.size >= MAX_KEYS) {
    for (const [k, w] of store) {
      if (w.hits.every((t) => now - t >= windowMs)) store.delete(k)
      if (store.size < MAX_KEYS / 2) break
    }
  }

  let window = store.get(key)
  if (!window) {
    window = { hits: [] }
    store.set(key, window)
  }

  window.hits = window.hits.filter((t) => now - t < windowMs)

  if (window.hits.length >= max) {
    const oldest = window.hits[0]
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
    return { ok: false, remaining: 0, retryAfterSeconds }
  }

  window.hits.push(now)
  return { ok: true, remaining: max - window.hits.length, retryAfterSeconds: 0 }
}

/** Test helper — clears all windows. */
export function resetRateLimits(): void {
  store.clear()
}
