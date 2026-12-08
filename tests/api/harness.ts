// Test muhiti: PGlite (haqiqiy PostgreSQL, xotirada) + barcha Netlify Database migratsiyalari
// + haqiqiy server ilovasi (createApp). So‘rovlar HTTP Request obyektlari orqali yuboriladi.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from '../../server/app'
import { pgliteDb, TEMPORAL_PARSERS } from '../../server/db'
import { memoryStore } from '../../server/files'
import { base32Decode, hotp, totpStep } from '../../server/crypto'

const here = dirname(fileURLToPath(import.meta.url))
export const root = join(here, '..', '..')
export const MIGRATIONS = join(root, 'netlify', 'database', 'migrations')

export async function createPg() {
  const pg = await PGlite.create({ parsers: TEMPORAL_PARSERS })
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    try {
      await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
    } catch (e) {
      throw new Error(`${file}: ${(e as Error).message}`)
    }
  }
  return pg
}

export const ORIGIN = 'https://halol.test'

/** Boshqariladigan soat (TOTP testlari uchun) */
export const clock = { now: Date.now() }

export async function createTestEnv() {
  const pg = await createPg()
  const db = pgliteDb(pg)
  const stores = { evidence: memoryStore(), media: memoryStore() }
  const app = createApp({
    db: async () => db,
    stores: () => stores,
    env: { appSecret: 'test-secret-'.padEnd(48, 'x'), secureCookies: true, bootstrapAdminEmail: 'root@example.com' },
    now: () => clock.now,
  })
  return { pg, db, stores, app }
}

let ipCounter = 1

/** Brauzerga o‘xshash mijoz: cookie saqlaydi */
export class Agent {
  cookie = ''
  ip = `10.0.0.${ipCounter++}`
  constructor(private app: ReturnType<typeof createApp>) {}

  async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const init: RequestInit = { method, headers: { origin: ORIGIN, ...headers } }
    if (this.cookie) (init.headers as Record<string, string>).cookie = this.cookie
    if (body instanceof Uint8Array) {
      init.body = body as unknown as BodyInit
      ;(init.headers as Record<string, string>)['content-type'] = 'application/octet-stream'
    } else if (body !== undefined) {
      init.body = JSON.stringify(body)
      ;(init.headers as Record<string, string>)['content-type'] = 'application/json'
    }
    const res = await this.app(new Request(ORIGIN + path, init), { ip: this.ip })
    const set = res.headers.get('set-cookie')
    if (set) {
      const [pair] = set.split(';')
      this.cookie = pair.endsWith('=') ? '' : pair
    }
    return res
  }

  async call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.raw(method, path, body)
    const data = (await res.json()) as any
    if (!res.ok) throw new Error(data?.error ?? `HTTP ${res.status}`)
    return data as T
  }

  rpc<T = any>(fn: string, args: Record<string, unknown> = {}) {
    return this.call<T>('POST', `/api/rpc/${fn}`, args)
  }

  async select<T = any>(table: string, extra: Record<string, unknown> = {}): Promise<T[]> {
    const r = await this.call<{ data: T[] }>('POST', '/api/db', { table, action: 'select', ...extra })
    return r.data
  }

  db(req: Record<string, unknown>) {
    return this.call('POST', '/api/db', req)
  }
}

export async function expectError(promise: Promise<unknown>, code: string) {
  try {
    await promise
  } catch (e) {
    const msg = (e as Error).message
    if (!msg.includes(code)) throw new Error(`Kutilgan xato "${code}", olingan: ${msg}`)
    return
  }
  throw new Error(`Xato kutilgan edi: ${code}`)
}

export const STRONG = 'Kuchli-Parol-2026'

export async function registerAgent(app: ReturnType<typeof createApp>, email: string, data: Record<string, unknown> = {}) {
  const a = new Agent(app)
  await a.call('POST', '/api/auth/register', {
    email, password: STRONG,
    data: { first_name: 'Test', last_name: email.split('@')[0].replace(/[^a-z]/gi, '') || 'Talaba', terms_accepted: true, ...data },
  })
  return a
}

/** Xodim: rol beriladi va autentifikator ulanib, AAL2 sessiya olinadi */
export async function staffAgent(env: Awaited<ReturnType<typeof createTestEnv>>, email: string, roles: string[]) {
  const a = await registerAgent(env.app, email)
  const me = await a.call('GET', '/api/auth/session')
  for (const role of roles) {
    await env.pg.query(`insert into public.user_roles (user_id, role_id) select $1, id from public.roles where name = $2`, [me.user.id, role])
  }
  const enroll = await a.call<{ id: string; secret: string }>('POST', '/api/auth/mfa/enroll')
  const code = hotp(base32Decode(enroll.secret), totpStep(clock.now))
  await a.call('POST', '/api/auth/mfa/verify', { factor_id: enroll.id, code })
  return Object.assign(a, { userId: me.user.id as string, secret: enroll.secret })
}
