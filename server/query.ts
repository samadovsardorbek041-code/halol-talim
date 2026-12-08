// =====================================================================
// Jadval so‘rovlari: brauzerdan kelgan tavsifni (jadval, ustunlar, filtrlar)
// xavfsiz, parametrlangan SQL’ga aylantiradi. Jadval/ustun nomlari faqat
// oq ro‘yxatdan (POLICIES + information_schema) olinadi; qiymatlar har doim $n parametr.
// =====================================================================
import type { Ctx, Queryable, Row } from './db'
import { HttpError } from './http'
import { POLICIES, PROTECTED_COLUMNS, RELATIONS, type Policy } from './policies'

type ColMeta = { name: string; dataType: string; udt: string }
type TableMeta = Map<string, ColMeta>
let metaCache: Map<string, TableMeta> | null = null

export async function loadMeta(c: Queryable): Promise<Map<string, TableMeta>> {
  if (metaCache) return metaCache
  const { rows } = await c.query<{ table_name: string; column_name: string; data_type: string; udt_name: string }>(
    `select table_name, column_name, data_type, udt_name from information_schema.columns
     where table_schema = 'public' and table_name = any($1::text[])`,
    [`{${Object.keys(POLICIES).join(',')}}`],
  )
  const m = new Map<string, TableMeta>()
  for (const r of rows) {
    if (!m.has(r.table_name)) m.set(r.table_name, new Map())
    m.get(r.table_name)!.set(r.column_name, { name: r.column_name, dataType: r.data_type, udt: r.udt_name })
  }
  metaCache = m
  return m
}

export function resetMetaCache() {
  metaCache = null
}

export type Filter = [string, string, unknown]
export type QueryRequest = {
  table: string
  action: 'select' | 'insert' | 'update' | 'delete'
  select?: string
  filters?: Filter[]
  order?: { column: string; ascending?: boolean; nullsFirst?: boolean }[]
  limit?: number
  offset?: number
  count?: 'exact'
  values?: Row | Row[]
  returning?: boolean
}

const q = (ident: string) => `"${ident.replace(/"/g, '""')}"`

function pgArrayLiteral(arr: unknown[]): string {
  return `{${arr
    .map((v) => (v === null || v === undefined ? 'NULL' : `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`))
    .join(',')}}`
}

/** Qiymatni ustun turiga mos parametrga aylantirish */
function serialize(col: ColMeta, v: unknown): unknown {
  if (v === undefined || v === null) return null
  if (col.dataType === 'jsonb' || col.dataType === 'json') return JSON.stringify(v)
  if (col.dataType === 'ARRAY') {
    if (!Array.isArray(v)) throw new HttpError('INVALID_INPUT')
    return pgArrayLiteral(v)
  }
  if (typeof v === 'object') throw new HttpError('INVALID_INPUT')
  return v
}

class Params {
  list: unknown[] = []
  add(v: unknown) {
    this.list.push(v)
    return `$${this.list.length}`
  }
}

function policyFor(table: string, ctx: Ctx): Policy {
  const p = POLICIES[table]
  if (!p) throw new HttpError('NOT_FOUND', 404)
  return p
}

function column(meta: TableMeta, name: unknown): ColMeta {
  if (typeof name !== 'string' || !meta.has(name)) throw new HttpError('INVALID_COLUMN')
  return meta.get(name)!
}

function whereClause(meta: TableMeta, filters: Filter[] | undefined, params: Params): string[] {
  const out: string[] = []
  for (const f of filters ?? []) {
    if (!Array.isArray(f) || f.length !== 3) throw new HttpError('INVALID_FILTER')
    const [name, op, value] = f
    const col = column(meta, name)
    const c = q(col.name)
    switch (op) {
      case 'eq':
      case 'neq':
      case 'gt':
      case 'gte':
      case 'lt':
      case 'lte': {
        const sym = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[op]
        if (value === null) throw new HttpError('INVALID_FILTER')
        out.push(`${c} ${sym} ${params.add(serialize(col, value))}`)
        break
      }
      case 'in': {
        if (!Array.isArray(value) || value.length > 500) throw new HttpError('INVALID_FILTER')
        out.push(value.length === 0 ? 'false' : `${c} in (${value.map((v) => params.add(serialize(col, v))).join(', ')})`)
        break
      }
      case 'is':
        if (value === null) out.push(`${c} is null`)
        else if (value === true) out.push(`${c} is true`)
        else if (value === false) out.push(`${c} is false`)
        else throw new HttpError('INVALID_FILTER')
        break
      case 'not.is':
        if (value !== null) throw new HttpError('INVALID_FILTER')
        out.push(`${c} is not null`)
        break
      case 'ilike':
      case 'like':
        if (typeof value !== 'string' || value.length > 200) throw new HttpError('INVALID_FILTER')
        out.push(`${c}::text ${op} ${params.add(value)}`)
        break
      case 'contains':
        out.push(`${c} @> ${params.add(serialize(col, value))}`)
        break
      default:
        throw new HttpError('INVALID_FILTER')
    }
  }
  return out
}

/** "*, complaint_categories(code,title)" ko‘rinishidagi tanlovni tahlil qilish */
function parseSelect(sel: string | undefined): { cols: string[] | '*'; embeds: { rel: string; cols: string[] | '*' }[] } {
  const raw = (sel ?? '*').replace(/\s+/g, '')
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of raw) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur) parts.push(cur)
  let cols: string[] | '*' = []
  const embeds: { rel: string; cols: string[] | '*' }[] = []
  for (const p of parts) {
    const m = p.match(/^([a-z_]+)\(([a-z_,*]*)\)$/)
    if (m) {
      const inner = m[2] === '*' || m[2] === '' ? '*' : m[2].split(',')
      embeds.push({ rel: m[1], cols: inner })
    } else if (p === '*') cols = '*'
    else if (/^[a-z_][a-z0-9_]*$/.test(p)) {
      if (cols !== '*') cols.push(p)
    } else throw new HttpError('INVALID_SELECT')
  }
  if (Array.isArray(cols) && cols.length === 0 && embeds.length === 0) cols = '*'
  return { cols, embeds }
}

function readCondition(policy: Policy, ctx: Ctx): string {
  if (!policy.read) throw new HttpError('FORBIDDEN', 403)
  if (!ctx.userId && !policy.anon) throw new HttpError('AUTH_REQUIRED', 401)
  return `(${policy.read})`
}

function selectList(table: string, meta: Map<string, TableMeta>, sel: ReturnType<typeof parseSelect>, ctx: Ctx): string {
  const tmeta = meta.get(table)!
  const items: string[] = []
  if (sel.cols === '*') items.push(`${q(table)}.*`)
  else for (const c of sel.cols) items.push(q(column(tmeta, c).name))

  for (const e of sel.embeds) {
    const rel = RELATIONS[table]?.[e.rel]
    const relPolicy = POLICIES[e.rel]
    if (!rel || !relPolicy) throw new HttpError('INVALID_SELECT')
    const rmeta = meta.get(e.rel)!
    const cond = readCondition(relPolicy, ctx)
    const obj =
      e.cols === '*'
        ? 'to_jsonb(e)'
        : `jsonb_build_object(${e.cols.map((c) => `'${column(rmeta, c).name}', e.${q(c)}`).join(', ')})`
    const from = `from public.${q(e.rel)} e where e.${q(rel.foreign)} = public.${q(table)}.${q(rel.local)} and ${cond}`
    if (rel.kind === 'one') items.push(`(select ${obj} ${from} limit 1) as ${q(e.rel)}`)
    else {
      const ord = rel.order ? ` order by e.${q(rel.order)}` : ''
      items.push(`coalesce((select jsonb_agg(${obj}${ord}) ${from}), '[]'::jsonb) as ${q(e.rel)}`)
    }
  }
  return items.join(', ')
}

function writableValues(policyCols: string[] | undefined, meta: TableMeta, values: Row): Row {
  const out: Row = {}
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined) continue
    if (PROTECTED_COLUMNS.has(k)) continue
    if (policyCols && !policyCols.includes(k)) throw new HttpError('FORBIDDEN_COLUMN', 403)
    column(meta, k)
    out[k] = v
  }
  return out
}

export async function runQuery(c: Queryable, ctx: Ctx, req: QueryRequest): Promise<{ data: unknown; count?: number }> {
  if (!req || typeof req.table !== 'string') throw new HttpError('INVALID_QUERY')
  const policy = policyFor(req.table, ctx)
  const meta = await loadMeta(c)
  const tmeta = meta.get(req.table)
  if (!tmeta) throw new HttpError('NOT_FOUND', 404)
  const table = `public.${q(req.table)}`
  const params = new Params()

  if (req.action === 'select') {
    const sel = parseSelect(req.select)
    const where = [readCondition(policy, ctx), ...whereClause(tmeta, req.filters, params)]
    const whereSql = where.join(' and ')
    const order = (req.order ?? [])
      .map((o) => `${q(column(tmeta, o.column).name)} ${o.ascending === false ? 'desc' : 'asc'} nulls ${o.nullsFirst ? 'first' : 'last'}`)
      .join(', ')
    const limit = Math.min(Math.max(Number(req.limit ?? 1000) || 1000, 1), 1000)
    const offset = Math.max(Number(req.offset ?? 0) || 0, 0)
    const sql = `select ${selectList(req.table, meta, sel, ctx)} from ${table} where ${whereSql}${order ? ` order by ${order}` : ''} limit ${limit} offset ${offset}`
    const { rows } = await c.query(sql, params.list)
    let count: number | undefined
    if (req.count === 'exact') {
      const r = await c.query<{ n: number }>(`select count(*)::int as n from ${table} where ${whereSql}`, params.list)
      count = r.rows[0]?.n ?? 0
    }
    return { data: rows, count }
  }

  if (!ctx.userId) throw new HttpError('AUTH_REQUIRED', 401)

  if (req.action === 'insert') {
    if (!policy.insert) throw new HttpError('FORBIDDEN', 403)
    const list = Array.isArray(req.values) ? req.values : [req.values ?? {}]
    if (list.length === 0 || list.length > 200) throw new HttpError('INVALID_INPUT')
    const rowsSql: string[] = []
    const forcedKeys = Object.keys(policy.insert.force ?? {})
    const cleaned = list.map((v) => {
      // Majburiy ustunlar (masalan, author_id) mijoz yuborgan qiymat o‘rniga server tomonidan qo‘yiladi
      const input = Object.fromEntries(Object.entries(v ?? {}).filter(([k]) => !forcedKeys.includes(k)))
      return writableValues(policy.insert!.columns, tmeta, input)
    })
    const cols = [...new Set(cleaned.flatMap((r) => Object.keys(r).filter((k) => r[k] !== undefined)))]
    const forced = Object.entries(policy.insert.force ?? {})
    for (const r of cleaned) {
      const vals = cols.map((k) => (k in r && r[k] !== undefined ? params.add(serialize(tmeta.get(k)!, r[k])) : 'default'))
      for (const [, expr] of forced) vals.push(expr)
      rowsSql.push(`(${vals.join(', ')})`)
    }
    const allCols = [...cols, ...forced.map(([k]) => k)].map(q)
    if (allCols.length === 0) throw new HttpError('INVALID_INPUT')
    const sql = `with w as (insert into ${table} (${allCols.join(', ')}) values ${rowsSql.join(', ')} returning *)
                 select w.*, (${policy.insert.check}) as "__ok" from w`
    const { rows } = await c.query<Row>(sql, params.list)
    if (rows.some((r) => r.__ok !== true)) throw new HttpError('FORBIDDEN', 403)
    return { data: req.returning ? rows.map(({ __ok, ...r }) => r) : null }
  }

  if (req.action === 'update') {
    if (!policy.update) throw new HttpError('FORBIDDEN', 403)
    const values = writableValues(policy.update.columns, tmeta, (req.values as Row) ?? {})
    const keys = Object.keys(values)
    if (keys.length === 0) throw new HttpError('INVALID_INPUT')
    const filters = whereClause(tmeta, req.filters, params)
    if (filters.length === 0) throw new HttpError('FILTER_REQUIRED')
    const sets = keys.map((k) => `${q(k)} = ${params.add(serialize(tmeta.get(k)!, values[k]))}`)
    const check = policy.update.check ?? policy.update.using
    const sql = `with w as (update ${table} set ${sets.join(', ')} where (${policy.update.using}) and ${filters.join(' and ')} returning *)
                 select w.*, (${check}) as "__ok" from w`
    const { rows } = await c.query<Row>(sql, params.list)
    if (rows.some((r) => r.__ok !== true)) throw new HttpError('FORBIDDEN', 403)
    return { data: req.returning ? rows.map(({ __ok, ...r }) => r) : null }
  }

  if (req.action === 'delete') {
    if (!policy.delete) throw new HttpError('FORBIDDEN', 403)
    const filters = whereClause(tmeta, req.filters, params)
    if (filters.length === 0) throw new HttpError('FILTER_REQUIRED')
    const { rows } = await c.query(`delete from ${table} where (${policy.delete.using}) and ${filters.join(' and ')} returning *`, params.list)
    return { data: req.returning ? rows : null }
  }

  throw new HttpError('INVALID_QUERY')
}
