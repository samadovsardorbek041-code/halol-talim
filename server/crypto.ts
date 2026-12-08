// Kriptografik yordamchilar — faqat Node.js o‘rnatilgan `node:crypto` moduli (tashqi kutubxonasiz)
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

// ---------------------------------------------------------------------
// Parollar: scrypt (N=2^15, r=8, p=1) — har bir parol uchun alohida tuz
// ---------------------------------------------------------------------
const SCRYPT = { N: 32768, r: 8, p: 1, keylen: 64, maxmem: 96 * 1024 * 1024 }

function scryptAsync(password: string, salt: Buffer, opts = SCRYPT): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, opts.keylen, { N: opts.N, r: opts.r, p: opts.p, maxmem: opts.maxmem }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt)
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [, n, r, p, saltB64, keyB64] = parts
  const expected = Buffer.from(keyB64, 'base64')
  const key = await scryptAsync(password, Buffer.from(saltB64, 'base64'), {
    ...SCRYPT, N: Number(n), r: Number(r), p: Number(p), keylen: expected.length,
  })
  return key.length === expected.length && timingSafeEqual(key, expected)
}

/** Mavjud bo‘lmagan foydalanuvchi uchun ham bir xil vaqt sarflash (foydalanuvchini aniqlashning oldini olish) */
export const DUMMY_HASH = 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64')

// ---------------------------------------------------------------------
// Tokenlar va xeshlar
// ---------------------------------------------------------------------
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url')
export const sha256Hex = (s: string) => createHash('sha256').update(s).digest('hex')
export const hmacHex = (key: string | Buffer, s: string) => createHmac('sha256', key).update(s).digest('hex')

/** APP_SECRET dan maqsadga qarab alohida kalit hosil qilish */
export function deriveKey(appSecret: string, label: string): Buffer {
  return createHmac('sha256', appSecret).update(`halol-talim:${label}`).digest()
}

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

// ---------------------------------------------------------------------
// AES-256-GCM (TOTP sir kalitlarini bazada shifrlangan saqlash uchun)
// ---------------------------------------------------------------------
export function encrypt(key: Buffer, plain: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ct = Buffer.concat([cipher.update(plain), cipher.final()])
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${ct.toString('base64')}`
}

export function decrypt(key: Buffer, payload: string): Buffer {
  const [v, ivB64, tagB64, ctB64] = payload.split(':')
  if (v !== 'v1') throw new Error('UNSUPPORTED_CIPHERTEXT')
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'))
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()])
}

// ---------------------------------------------------------------------
// TOTP (RFC 6238) — Google Authenticator, Microsoft Authenticator va boshqalar bilan mos
// ---------------------------------------------------------------------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Encode(buf: Buffer): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const ch of clean) {
    const idx = B32.indexOf(ch)
    if (idx < 0) throw new Error('INVALID_BASE32')
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(counter))
  const mac = createHmac('sha1', secret).update(msg).digest()
  const offset = mac[mac.length - 1] & 0x0f
  const code = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3]
  return String(code % 1_000_000).padStart(6, '0')
}

export const totpStep = (nowMs: number) => Math.floor(nowMs / 1000 / 30)

/** Kod mos kelsa, ishlatilgan qadamni qaytaradi (±1 qadam soat farqi uchun); aks holda null */
export function verifyTotp(secret: Buffer, code: string, nowMs: number, lastUsedStep: number | null): number | null {
  if (!/^\d{6}$/.test(code)) return null
  const current = totpStep(nowMs)
  for (const step of [current - 1, current, current + 1]) {
    if (lastUsedStep !== null && step <= lastUsedStep) continue // takroriy foydalanishdan himoya
    if (safeEqual(hotp(secret, step), code)) return step
  }
  return null
}
