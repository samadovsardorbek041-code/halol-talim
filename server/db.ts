// Ma’lumotlar bazasi ulanishi va tranzaksiyalar.
// Production: Netlify Database (PostgreSQL) — `pg` drayveri, NETLIFY_DB_URL orqali.
// Lokal ishlab chiqish va testlar: PGlite (xotiradagi PostgreSQL) — xuddi shu interfeys.
import { HttpError } from './http'

export type Row = Record<string, unknown>
export interface Queryable {
  query<T = Row>(text: string, params?: unknown[]): Promise<{ rows: T[] }>
}
export interface Client extends Queryable {
  release(): void
}
export interface Db {
  connect(): Promise<Client>
}

/** Joriy so‘rov egasi — SQL funksiyalar auth.uid(), auth.jwt() va private.my_user_ref() orqali o‘qiydi */
export type Ctx = { userId: string | null; aal: 'aal1' | 'aal2'; userRef: string | null; sessionId: string | null }

export const ANON: Ctx = { userId: null, aal: 'aal1', userRef: null, sessionId: null }

export async function setContext(c: Queryable, ctx: Ctx) {
  await c.query(
    "select set_config('app.user_id', $1, true), set_config('app.aal', $2, true), set_config('app.user_ref', $3, true)",
    [ctx.userId ?? '', ctx.aal, ctx.userRef ?? ''],
  )
}

/** Bitta ulanish, bitta tranzaksiya. Xato bo‘lsa hammasi bekor qilinadi (rollback). */
export async function transaction<T>(db: Db, fn: (c: Queryable) => Promise<T>): Promise<T> {
  const c = await db.connect()
  try {
    await c.query('begin')
    const result = await fn(c)
    await c.query('commit')
    return result
  } catch (e) {
    try {
      await c.query('rollback')
    } catch {
      /* ulanish uzilgan bo‘lishi mumkin */
    }
    throw e
  } finally {
    c.release()
  }
}

/** PostgreSQL xatosini foydalanuvchiga ko‘rsatiladigan kodga aylantirish */
export function mapDbError(e: unknown): HttpError | null {
  if (e instanceof HttpError) return e
  const err = e as { code?: string; message?: string }
  const msg = String(err?.message ?? '')
  switch (err?.code) {
    case 'P0001': // raise exception 'KOD' — SQL funksiyalaridagi biznes xatolar
      return new HttpError(msg, msg === 'FORBIDDEN' ? 403 : msg === 'NOT_FOUND' ? 404 : msg === 'RATE_LIMITED' ? 429 : 400)
    case '23505':
      return new HttpError('DUPLICATE', 409)
    case '23503':
      return new HttpError('IN_USE', 409)
    case '23502':
    case '23514':
    case '22P02':
    case '22001':
    case '22003':
    case '22007':
    case '22008':
    case '22023':
      return new HttpError('INVALID_INPUT', 400)
    case '42501':
      return new HttpError('FORBIDDEN', 403)
    default:
      return null
  }
}

// ---------------------------------------------------------------------
// Sana/vaqt qiymatlari JS Date’ga aylantirilmaydi (vaqt mintaqasi siljishi bo‘lmasin):
// date → "2026-12-08", timestamptz → ISO 8601 "2026-12-08T09:00:00.123+00:00"
// ---------------------------------------------------------------------
const toIso = (v: string) => v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')
export const TEMPORAL_PARSERS: Record<number, (v: string) => string> = {
  1082: (v) => v, // date
  1083: (v) => v, // time
  1114: (v) => v.replace(' ', 'T'), // timestamp
  1184: toIso, // timestamptz
  1266: (v) => v, // timetz
}

// ---------------------------------------------------------------------
// Production: pg.Pool (sanalar matn ko‘rinishida qaytadi — vaqt mintaqasi siljishining oldini olish)
// ---------------------------------------------------------------------
let pool: Db | null = null

export async function netlifyDb(): Promise<Db> {
  if (pool) return pool
  const [{ default: pg }, { getConnectionString }] = await Promise.all([import('pg'), import('@netlify/database')])
  let connectionString = ''
  try {
    connectionString = getConnectionString()
  } catch {
    connectionString = process.env.NETLIFY_DB_URL ?? ''
  }
  if (!connectionString) throw new HttpError('DATABASE_NOT_CONFIGURED', 503)
  const p = new pg.Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    types: {
      getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
        TEMPORAL_PARSERS[oid] ?? pg.types.getTypeParser(oid, format as 'text')) as typeof pg.types.getTypeParser,
    },
  })
  pool = { connect: () => p.connect() as unknown as Promise<Client> }
  return pool
}

// ---------------------------------------------------------------------
// PGlite (lokal/test) — bitta ulanish, so‘rovlar navbat bilan bajariladi
// ---------------------------------------------------------------------
type PGliteLike = { query<T>(q: string, p?: unknown[]): Promise<{ rows: T[] }> }

export function pgliteDb(pg: PGliteLike): Db {
  let queue: Promise<void> = Promise.resolve()
  return {
    async connect() {
      let release!: () => void
      const prev = queue
      queue = new Promise<void>((r) => (release = r))
      await prev
      return { query: <T>(q: string, p?: unknown[]) => pg.query<T>(q, p), release }
    },
  }
}
