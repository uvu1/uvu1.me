import { parseCookie, stringifySetCookie } from 'cookie'

const CLIENT_ID_COOKIE = 'uvu1_client_id'
const CLIENT_ID_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

const CLIENT_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// The final base64url character of a SHA-256 signature has two zero padding bits.
const SIGNATURE_RE = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/
const encoder = new TextEncoder()

function signingKey(secret: string) {
  return crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'],
  )
}

function clientCookie(header: string) {
  // Existing clients use the last well-formed cookie with this name.
  for (const pair of header.split(';').reverse()) {
    try {
      const cookies = parseCookie(pair, { decode: decodeURIComponent })
      for (const [name, value] of Object.entries(cookies)) {
        if (decodeURIComponent(name) === CLIENT_ID_COOKIE) return value
      }
    } catch {
      // Ignore malformed percent escapes, as in the original cookie format.
    }
  }
}

export async function getLikeClientIdFromCookie(request: Request, secret: string) {
  const value = clientCookie(request.headers.get('cookie') ?? '')
  if (!value) return undefined

  const [id, signature, ...extra] = value.split('.')
  const clientId = id.trim().toLowerCase()
  if (!CLIENT_ID_RE.test(clientId) || extra.length || !signature || !SIGNATURE_RE.test(signature)) {
    return undefined
  }

  const valid = await crypto.subtle.verify(
    'HMAC', await signingKey(secret), Uint8Array.fromBase64(signature, { alphabet: 'base64url' }), encoder.encode(clientId),
  )
  return valid ? clientId : undefined
}

export async function createLikeClientIdCookie(clientId: string, secret: string) {
  const id = clientId.toLowerCase()
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), encoder.encode(id))
  const encoded = new Uint8Array(signature).toBase64({ alphabet: 'base64url', omitPadding: true })
  return stringifySetCookie({
    name: CLIENT_ID_COOKIE,
    value: `${id}.${encoded}`,
    path: '/',
    maxAge: CLIENT_ID_MAX_AGE_SECONDS,
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
  })
}

export async function getOrCreateLikeClientId(
  request: Request,
  secret: string,
): Promise<{ clientId: string; setCookie?: string }> {
  const existingClientId = await getLikeClientIdFromCookie(request, secret)

  if (existingClientId) {
    return {
      clientId: existingClientId,
    }
  }

  const clientId = crypto.randomUUID()
  const setCookie = await createLikeClientIdCookie(clientId, secret)

  return {
    clientId,
    setCookie,
  }
}
