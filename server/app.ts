// =====================================================================
// HALOL TA’LIM — server API (Netlify Functions). Barcha so‘rovlar shu yerdan o‘tadi.
// Har bir so‘rov: bitta tranzaksiya → sessiya aniqlanadi → foydalanuvchi konteksti
// o‘rnatiladi → amal bajariladi → commit (xatoda rollback).
// =====================================================================
import { askAi } from './ai'
import * as auth from './auth'
import type { AppEnv } from './auth'
import { mapDbError, setContext, transaction, type Db } from './db'
import { abortEvidence, serveMedia, uploadEvidencePart, uploadMedia, viewEvidencePart, type Stores, CHUNK, deletePrefix } from './files'
import { fail, HttpError, json, readBytes, readJson } from './http'
import { runQuery, type QueryRequest } from './query'
import { callRpc } from './rpc'

export type Deps = {
  db: () => Promise<Db>
  stores: () => Stores
  env: AppEnv
  now?: () => number
  fetch?: typeof fetch
}

export function createApp(deps: Deps) {
  const now = deps.now ?? Date.now
  const fetchImpl = deps.fetch ?? fetch

  return async function handle(req: Request, info: { ip?: string } = {}): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'
    const method = req.method.toUpperCase()
    const ip = info.ip ?? 'unknown'

    // Ommaviy media fayllar (sessiya kerak emas)
    if (method === 'GET' && path.startsWith('/media/')) {
      try {
        return await serveMedia(deps.stores(), path)
      } catch (e) {
        console.error('media', e)
        return new Response('Error', { status: 500 })
      }
    }
    if (!path.startsWith('/api/')) return fail('NOT_FOUND', 404)

    // CSRF himoyasi: holatni o‘zgartiruvchi so‘rovlar faqat shu saytning o‘zidan
    if (method !== 'GET' && method !== 'HEAD') {
      const origin = req.headers.get('origin')
      if (origin && origin !== url.origin) return fail('FORBIDDEN_ORIGIN', 403)
      const fetchSite = req.headers.get('sec-fetch-site')
      if (fetchSite && !['same-origin', 'none'].includes(fetchSite)) return fail('FORBIDDEN_ORIGIN', 403)
    }
    if (!deps.env.appSecret || deps.env.appSecret.length < 32) return fail('SERVER_NOT_CONFIGURED', 503)

    let db: Db
    try {
      db = await deps.db()
    } catch (e) {
      const he = e instanceof HttpError ? e : null
      if (!he) console.error('db', e)
      return fail(he?.code ?? 'DATABASE_NOT_CONFIGURED', he?.status ?? 503)
    }

    try {
      return await transaction(db, async (c) => {
        const s = await auth.loadSession(c, req, deps.env)
        await setContext(c, s)
        const route = `${method} ${path}`
        const withCookie = (r: auth.AuthResult) => {
          const res = json(r.body, r.status ?? 200, r.cookie ? { 'set-cookie': r.cookie } : {})
          return res
        }
        const staleCookie: Record<string, string> = s.stale ? { 'set-cookie': auth.clearCookie(deps.env) } : {}

        switch (route) {
          case 'GET /api/health':
            return json({ ok: true })
          case 'GET /api/auth/session':
            return json(await auth.sessionPayload(c, s), 200, staleCookie)
          case 'POST /api/auth/register':
            return withCookie(await auth.register(c, deps.env, await readJson(req), ip))
          case 'POST /api/auth/login':
            return withCookie(await auth.login(c, deps.env, await readJson(req), ip))
          case 'POST /api/auth/logout':
            return withCookie(await auth.logout(c, deps.env, s, await readJson(req)))
          case 'POST /api/auth/password':
            return withCookie(await auth.changePassword(c, deps.env, s, await readJson(req)))
          case 'POST /api/auth/email':
            return withCookie(await auth.changeEmail(c, deps.env, s, await readJson(req)))
          case 'POST /api/auth/reset':
            return withCookie(await auth.resetWithToken(c, deps.env, await readJson(req), ip))
          case 'POST /api/auth/mfa/enroll':
            return withCookie(await auth.mfaEnroll(c, deps.env, s))
          case 'POST /api/auth/mfa/verify':
            return withCookie(await auth.mfaVerify(c, deps.env, s, await readJson(req), now()))
          case 'POST /api/auth/mfa/unenroll':
            return withCookie(await auth.mfaUnenroll(c, s, await readJson(req)))
          case 'POST /api/admin/reset-link':
            return withCookie(await auth.createResetLink(c, deps.env, s, await readJson(req), url.origin))
          case 'POST /api/account/delete':
            return withCookie(await auth.deleteAccount(c, deps.env, s, await readJson(req)))
          case 'POST /api/db': {
            const r = await runQuery(c, s, await readJson<QueryRequest>(req, 1024 * 1024))
            return json(r)
          }
          case 'POST /api/evidence/upload':
            return json(await uploadEvidencePart(c, s, deps.stores(), url, await readBytes(req, CHUNK)))
          case 'POST /api/evidence/abort':
            return json(await abortEvidence(c, s, deps.stores(), (await readJson(req)).attachment_id))
          case 'GET /api/evidence/view':
            return await viewEvidencePart(c, s, deps.stores(), url)
          case 'POST /api/media/upload':
            return json(await uploadMedia(c, s, deps.stores(), url, await readBytes(req, 4 * 1024 * 1024)))
          case 'POST /api/ai':
            return json(await askAi(c, deps.env, s.userId, await readJson(req, 64 * 1024), fetchImpl))
        }
        if (method === 'POST' && path.startsWith('/api/rpc/')) {
          const fn = path.slice('/api/rpc/'.length)
          return json(await callRpc(c, s, fn, await readJson(req)))
        }
        throw new HttpError('NOT_FOUND', 404)
      })
    } catch (e) {
      const mapped = mapDbError(e)
      if (mapped) return fail(mapped.code, mapped.status)
      console.error('api', e)
      return fail('generic', 500)
    }
  }
}

/** Kunlik tozalash: saqlash muddati o‘tgan murojaatlar, dalillar, eski sessiya va cheklov yozuvlari */
export async function runRetention(db: Db, stores: Stores) {
  return transaction(db, async (c) => {
    const { rows: plan } = await c.query<{ r: { storage_paths: string[] } }>('select public.retention_collect(true) as r')
    for (const p of plan[0]?.r?.storage_paths ?? []) await deletePrefix(stores.evidence, `${p}/`)
    const { rows: done } = await c.query<{ r: { complaint_ids: string[]; retention_days: number } }>('select public.retention_collect(false) as r')

    // 1 kundan ortiq tugallanmagan yuklashlar
    const { rows: stale } = await c.query<{ id: string; storage_path: string }>(
      `delete from public.complaint_attachments where scan_status = 'uploading' and created_at < now() - interval '1 day' returning id, storage_path`,
    )
    for (const a of stale) await deletePrefix(stores.evidence, `${a.storage_path}/`)

    await c.query(`delete from auth.sessions where expires_at < now()`)
    await c.query(`delete from auth.rate_events where created_at < now() - interval '30 days'`)
    await c.query(`delete from auth.password_reset_tokens where expires_at < now() - interval '7 days'`)
    await c.query(`delete from auth.mfa_factors where status = 'unverified' and created_at < now() - interval '1 day'`)
    return { complaints_removed: done[0]?.r?.complaint_ids?.length ?? 0, stale_uploads: stale.length }
  })
}
