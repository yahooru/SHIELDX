interface RateLimitEntry {
  count: number
  resetAt: number
}

const buckets = new Map<string, RateLimitEntry>()
const MAX_BUCKETS = 2_000

export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  pruneExpiredBuckets(now)

  const current = buckets.get(key)

  if (!current || current.resetAt <= now) {
    const resetAt = now + windowMs
    buckets.set(key, { count: 1, resetAt })
    return { limited: false, remaining: limit - 1, resetAt }
  }

  if (current.count >= limit) {
    return { limited: true, remaining: 0, resetAt: current.resetAt }
  }

  current.count += 1
  return { limited: false, remaining: limit - current.count, resetAt: current.resetAt }
}

export function rateLimitKey(request: Request, scope: string) {
  const trustedProxyHeaders = process.env.VERCEL === "1" || process.env.SHIELDX_TRUST_PROXY_HEADERS === "true"
  const forwardedFor = trustedProxyHeaders ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() : ""
  const realIp = trustedProxyHeaders ? request.headers.get("x-real-ip")?.trim() : ""
  const ip = sanitizeKeyPart(forwardedFor || realIp || "anonymous")
  return `${sanitizeKeyPart(scope)}:${ip}`
}

function pruneExpiredBuckets(now: number) {
  if (buckets.size <= MAX_BUCKETS) return

  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) {
      buckets.delete(key)
    }
  }
}

function sanitizeKeyPart(value: string) {
  return value.replace(/[^a-zA-Z0-9:._-]/g, "").slice(0, 96) || "unknown"
}
