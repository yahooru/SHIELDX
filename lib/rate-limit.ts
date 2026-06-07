interface RateLimitEntry {
  count: number
  resetAt: number
}

const buckets = new Map<string, RateLimitEntry>()

export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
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
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const realIp = request.headers.get("x-real-ip")?.trim()
  return `${scope}:${forwardedFor || realIp || "anonymous"}`
}
