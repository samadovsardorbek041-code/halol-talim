// =====================================================================
// SQL funksiyalarini chaqirish (RPC). Faqat oq ro‘yxatdagi funksiyalar.
// Har bir funksiya ichida ruxsat tekshiruvi bor (private.has_permission va h.k.).
// =====================================================================
import type { Ctx, Queryable } from './db'
import { HttpError } from './http'

/** anon: tizimga kirmaganlar ham chaqira oladi */
export const RPC: Record<string, { anon?: boolean }> = {
  get_public_stats: { anon: true },
  get_public_statistics: { anon: true },
  verify_certificate: { anon: true },
  get_survey_results: { anon: true },

  my_access: {},
  submit_complaint: {},
  is_my_complaint: {},
  get_my_complaints: {},
  find_my_complaint: {},
  get_my_complaint: {},
  post_complaint_message: {},
  admin_change_status: {},
  admin_assign_reviewer: {},
  admin_decide: {},
  admin_reveal_identity: {},
  admin_get_complaint_audit: {},
  can_view_evidence: {},
  submit_survey: {},
  admin_get_survey_text_answers: {},
  my_survey_participation: {},
  get_quiz: {},
  check_quiz_answer: {},
  submit_quiz: {},
  get_my_dashboard: {},
  export_my_data: {},
  admin_dashboard_stats: {},
  admin_analytics: {},
  log_export: {},
  admin_list_users: {},
  admin_list_staff: {},
  admin_set_user_role: {},
  admin_set_account_status: {},
  admin_broadcast: {},
}

type FnMeta = { args: Map<string, string>; retset: boolean; scalar: boolean }
let fnCache: Map<string, FnMeta> | null = null

async function loadFns(c: Queryable) {
  if (fnCache) return fnCache
  const { rows } = await c.query<{ proname: string; argnames: string[] | string | null; argtypes: string[] | string | null; proretset: boolean; is_scalar: boolean }>(
    `select p.proname,
            coalesce(p.proargnames[1:p.pronargs], '{}') as argnames,
            array(select format_type(t, null) from unnest(p.proargtypes::oid[]) t) as argtypes,
            p.proretset,
            (t.typtype not in ('c', 'p') and p.proargmodes is null) as is_scalar
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
     join pg_type t on t.oid = p.prorettype
     where n.nspname = 'public' and p.proname = any($1::text[])`,
    [`{${Object.keys(RPC).join(',')}}`],
  )
  const toArr = (v: string[] | string | null): string[] =>
    Array.isArray(v) ? v : typeof v === 'string' ? v.replace(/^\{|\}$/g, '').split(',').filter(Boolean).map((s) => s.replace(/^"|"$/g, '')) : []
  const m = new Map<string, FnMeta>()
  for (const r of rows) {
    const names = toArr(r.argnames)
    const types = toArr(r.argtypes)
    m.set(r.proname, { args: new Map(names.map((n, i) => [n, types[i] ?? 'text'])), retset: r.proretset, scalar: r.is_scalar })
  }
  fnCache = m
  return m
}

export function resetRpcCache() {
  fnCache = null
}

export async function callRpc(c: Queryable, ctx: Ctx, fn: string, args: Record<string, unknown>) {
  const spec = RPC[fn]
  if (!spec) throw new HttpError('NOT_FOUND', 404)
  if (!ctx.userId && !spec.anon) throw new HttpError('AUTH_REQUIRED', 401)
  const meta = (await loadFns(c)).get(fn)
  if (!meta) throw new HttpError('NOT_FOUND', 404)

  const params: unknown[] = []
  const named: string[] = []
  for (const [k, v] of Object.entries(args ?? {})) {
    const type = meta.args.get(k)
    if (!type) throw new HttpError('INVALID_ARGUMENT')
    if (v === undefined) continue
    params.push(v === null ? null : type === 'jsonb' || type === 'json' ? JSON.stringify(v) : typeof v === 'object' ? JSON.stringify(v) : v)
    named.push(`"${k}" => $${params.length}::${type}`)
  }
  const call = `public."${fn}"(${named.join(', ')})`
  if (meta.retset) {
    const { rows } = await c.query<Record<string, unknown>>(`select * from ${call}`, params)
    // setof <oddiy tur> — qiymatlar massivi (PostgREST bilan bir xil shakl)
    if (meta.scalar) return rows.map((r) => Object.values(r)[0])
    return rows
  }
  const { rows } = await c.query<{ r: unknown }>(`select ${call} as r`, params)
  return rows[0]?.r ?? null
}
