// HTTP yordamchilari: JSON javoblar, xatolar, cookie
export class HttpError extends Error {
  constructor(public code: string, public status = 400) {
    super(code)
  }
}

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data ?? null), { status, headers: { ...BASE_HEADERS, ...headers } })
}

export const fail = (code: string, status = 400) => json({ error: code }, status)

export async function readJson<T = Record<string, unknown>>(req: Request, maxBytes = 256 * 1024): Promise<T> {
  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > maxBytes) throw new HttpError('PAYLOAD_TOO_LARGE', 413)
  const text = await req.text()
  if (text.length > maxBytes) throw new HttpError('PAYLOAD_TOO_LARGE', 413)
  if (!text) return {} as T
  try {
    const v = JSON.parse(text)
    if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error()
    return v as T
  } catch {
    throw new HttpError('INVALID_JSON')
  }
}

export async function readBytes(req: Request, maxBytes: number): Promise<Uint8Array> {
  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > maxBytes) throw new HttpError('PAYLOAD_TOO_LARGE', 413)
  const buf = new Uint8Array(await req.arrayBuffer())
  if (buf.byteLength > maxBytes) throw new HttpError('PAYLOAD_TOO_LARGE', 413)
  return buf
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    const k = part.slice(0, i).trim()
    const v = part.slice(i + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  }
  return out
}

export function serializeCookie(name: string, value: string, opts: { maxAge: number; secure: boolean }): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${opts.maxAge}`]
  if (opts.secure) parts.push('Secure')
  return parts.join('; ')
}

export const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '')
export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
