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

async function hitRateLimit(params: {
  db: D1Database
  key: string
  limit: number
  windowSeconds: number
}) {
  const now = Math.floor(Date.now() / 1000)
  const windowStart = now - (now % params.windowSeconds)
  const reset = windowStart + params.windowSeconds

  const row = await params.db
    .prepare(
      `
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
      `,
    )
    .bind(params.key, windowStart)
    .first<RateLimitRow>()

  const count = row?.count ?? params.limit + 1
  const allowed = count <= params.limit
  const remaining = Math.max(0, params.limit - count)
  const retryAfter = Math.max(1, reset - now)

  const result = { allowed, limit: params.limit, remaining, reset, retryAfter }
  return { ...result, headers: createHeaders(result) } satisfies LikeRateLimitResult
}

function moreRestrictive(
  a: LikeRateLimitResult,
  b: LikeRateLimitResult,
): LikeRateLimitResult {
  if (!a.allowed) return a
  if (!b.allowed) return b

  return a.remaining <= b.remaining ? a : b
}

export async function checkLikeRateLimit(params: {
  db: D1Database
  request: Request
  slug: string
  clientId: string
}) {
  async function limitFor(scope: keyof typeof MAX_REQUESTS, value: string) {
    const key = hexDigest(await sha256(`likes:${scope}:${params.slug}:${value}`))
    return hitRateLimit({
      db: params.db,
      key,
      limit: MAX_REQUESTS[scope],
      windowSeconds: WINDOW_SECONDS,
    })
  }

  return moreRestrictive(
    await limitFor('client', params.clientId),
    await limitFor('ip', getClientIp(params.request)),
  )
}
