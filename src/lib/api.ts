// =====================================================================
// Server API mijozi (o‘z serverimiz — Netlify Functions, bir xil domen).
// Sessiya httpOnly cookie’da: JavaScript tokenni ko‘rmaydi va saqlamaydi.
// Barcha ruxsat tekshiruvlari serverda; bu yerda faqat so‘rov yuboriladi.
// =====================================================================

/** Backend har doim shu sayt bilan birga joylashadi */
export const apiEnabled = true

export class AppError extends Error {
  code: string
  status: number
  constructor(code: string, message?: string, status = 0) {
    super(message ?? code)
    this.code = code
    this.status = status
  }
}

export function extractCode(message: string): string {
  const m = message.match(/^([A-Z][A-Z_]+)(?::|$)/)
  return m ? m[1] : message
}

type Json = Record<string, unknown> | unknown[] | null

async function parse(res: Response) {
  const text = await res.text()
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}

export async function request<T>(method: 'GET' | 'POST', path: string, body?: Json | Blob | ArrayBuffer | Uint8Array): Promise<T> {
  let res: Response
  const binary = body instanceof Blob || body instanceof ArrayBuffer || body instanceof Uint8Array
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': binary ? 'application/octet-stream' : 'application/json' },
      body: body === undefined ? undefined : binary ? (body as BodyInit) : JSON.stringify(body),
    })
  } catch (e) {
    throw new AppError('network', (e as Error).message)
  }
  const data = await parse(res)
  if (!res.ok) {
    const code = (data as { error?: string } | null)?.error ?? (res.status >= 500 ? 'generic' : `HTTP_${res.status}`)
    if (res.status === 401 && code === 'AUTH_REQUIRED') window.dispatchEvent(new Event('ht:unauthorized'))
    throw new AppError(extractCode(code), code, res.status)
  }
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: Json | Blob | ArrayBuffer | Uint8Array = {}) => request<T>('POST', path, body),
}

/** SQL funksiyasini chaqirish (server oq ro‘yxati bo‘yicha) */
export function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  return api.post<T>(`/api/rpc/${fn}`, args ?? {})
}

// ---------------------------------------------------------------------
// Jadval so‘rovlari — zanjirli (from().select().eq()) qisqa interfeys
// ---------------------------------------------------------------------
type Filter = [string, string, unknown]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type QueryResult = { data: any; error: AppError | null; count: number | null }

class Query implements PromiseLike<QueryResult> {
  private action: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private columns: string | undefined
  private filters: Filter[] = []
  private orders: { column: string; ascending?: boolean; nullsFirst?: boolean }[] = []
  private lim: number | undefined
  private off: number | undefined
  private countMode: 'exact' | undefined
  private values: unknown
  private returning = false
  private mode: 'many' | 'single' | 'maybe' = 'many'

  constructor(private table: string) {}

  select(columns = '*', opts?: { count?: 'exact' }) {
    if (this.action === 'select') this.columns = columns
    else this.returning = true
    if (opts?.count) this.countMode = opts.count
    return this
  }
  insert(values: unknown) {
    this.action = 'insert'
    this.values = values
    return this
  }
  update(values: unknown) {
    this.action = 'update'
    this.values = values
    return this
  }
  delete() {
    this.action = 'delete'
    return this
  }
  private f(col: string, op: string, value: unknown) {
    this.filters.push([col, op, value])
    return this
  }
  eq(c: string, v: unknown) {
    return this.f(c, 'eq', v)
  }
  neq(c: string, v: unknown) {
    return this.f(c, 'neq', v)
  }
  gt(c: string, v: unknown) {
    return this.f(c, 'gt', v)
  }
  gte(c: string, v: unknown) {
    return this.f(c, 'gte', v)
  }
  lt(c: string, v: unknown) {
    return this.f(c, 'lt', v)
  }
  lte(c: string, v: unknown) {
    return this.f(c, 'lte', v)
  }
  in(c: string, v: unknown[]) {
    return this.f(c, 'in', v)
  }
  is(c: string, v: null | boolean) {
    return this.f(c, 'is', v)
  }
  ilike(c: string, v: string) {
    return this.f(c, 'ilike', v)
  }
  like(c: string, v: string) {
    return this.f(c, 'like', v)
  }
  contains(c: string, v: unknown) {
    return this.f(c, 'contains', v)
  }
  match(obj: Record<string, unknown>) {
    for (const [k, v] of Object.entries(obj)) this.f(k, 'eq', v)
    return this
  }
  order(column: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orders.push({ column, ...opts })
    return this
  }
  limit(n: number) {
    this.lim = n
    return this
  }
  range(from: number, to: number) {
    this.off = from
    this.lim = to - from + 1
    return this
  }
  single() {
    this.mode = 'single'
    return this
  }
  maybeSingle() {
    this.mode = 'maybe'
    return this
  }

  private async run(): Promise<QueryResult> {
    try {
      const r = await api.post<{ data: unknown; count?: number }>('/api/db', {
        table: this.table,
        action: this.action,
        select: this.columns,
        filters: this.filters,
        order: this.orders,
        limit: this.mode === 'many' ? this.lim : 2,
        offset: this.off,
        count: this.countMode,
        values: this.values as Record<string, unknown>,
        returning: this.returning || this.mode !== 'many',
      })
      let data = r.data
      if (this.mode !== 'many') {
        const rows = (data as unknown[] | null) ?? []
        if (rows.length > 1) throw new AppError('MULTIPLE_ROWS')
        if (rows.length === 0 && this.mode === 'single') throw new AppError('NOT_FOUND')
        data = rows[0] ?? null
      }
      return { data, error: null, count: r.count ?? null }
    } catch (e) {
      return { data: null, error: e instanceof AppError ? e : new AppError('generic', String(e)), count: null }
    }
  }

  then<R1 = QueryResult, R2 = never>(
    onfulfilled?: ((value: QueryResult) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return this.run().then(onfulfilled, onrejected)
  }
}

export const db = {
  from: (table: string) => new Query(table),
}

// ---------------------------------------------------------------------
// Media fayllar (yangilik muqovasi, kutubxona PDF, logotiplar)
// ---------------------------------------------------------------------
export async function uploadMedia(bucket: 'media' | 'branding', file: File): Promise<string> {
  const type = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '')
  const { url } = await api.post<{ url: string }>(`/api/media/upload?bucket=${bucket}&type=${encodeURIComponent(type)}`, file)
  return url
}
