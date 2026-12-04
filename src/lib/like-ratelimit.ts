import { hexDigest, sha256 } from './digest.js';

type RateLimitRow = {
  count: number
}

export type LikeRateLimitResult = {
  allowed: boolean
  limit: number
  remaining: number
  reset: number
  retryAfter: number
  headers: HeadersInit
}

const WINDOW_SECONDS = 60
const MAX_REQUESTS = { client: 20, ip: 60 }

function getClientIp(request: Request) {
  return (
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  )
}

function createHeaders(result: Omit<LikeRateLimitResult, 'headers'>) {
  return {
    'x-ratelimit-limit': String(result.limit),
    'x-ratelimit-remaining': String(result.remaining),
    'x-ratelimit-reset': String(result.reset),
    ...(result.allowed
      ? {}
      : {
          'retry-after': String(result.retryAfter),
        }),
  }
}

function rateLimitResult(limit: number, row?: RateLimitRow) {
  const count = row?.count ?? limit + 1
  return { limit, allowed: count <= limit, remaining: Math.max(0, limit - count) }
}

export async function checkLikeRateLimit(params: {
  db: D1Database
  request: Request
  slug: string
  clientId: string
}) {
  const now = Math.floor(Date.now() / 1000)
  const windowStart = now - (now % WINDOW_SECONDS)
  const reset = windowStart + WINDOW_SECONDS

  async function increment(scope: keyof typeof MAX_REQUESTS, value: string) {
    const key = hexDigest(await sha256(`likes:${scope}:${params.slug}:${value}`))
    return params.db.prepare(`
      INSERT INTO like_rate_limits (rate_key, window_start, count, updated_at)
      VALUES (?, ?, 1, CURRENT_TIMESTAMP)
      ON CONFLICT(rate_key) DO UPDATE SET
        window_start = excluded.window_start,
        count = CASE
          WHEN like_rate_limits.window_start = excluded.window_start
            THEN like_rate_limits.count + 1
          ELSE 1
        END,
        updated_at = CURRENT_TIMESTAMP
      RETURNING count
    `).bind(key, windowStart)
  }

  const statements = await Promise.all([
    increment('client', params.clientId),
    increment('ip', getClientIp(params.request)),
  ])
  const [clientRows, ipRows] = await params.db.batch<RateLimitRow>(statements)
  const client = rateLimitResult(MAX_REQUESTS.client, clientRows.results[0])
  const ip = rateLimitResult(MAX_REQUESTS.ip, ipRows.results[0])
  const useIp = client.allowed && (!ip.allowed || ip.remaining < client.remaining)
  const result = {
    ...(useIp ? ip : client),
    reset,
    retryAfter: reset - now,
  }
  return { ...result, headers: createHeaders(result) }
}
