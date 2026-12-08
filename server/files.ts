// =====================================================================
// Fayllar: dalillar (maxfiy) va media (ommaviy rasmlar/PDF).
// Netlify Blobs’da saqlanadi. Funksiya so‘rovi ~6 MB bilan cheklangani uchun
// katta fayllar 4 MB lik bo‘laklarda yuklanadi va ko‘riladi.
// Dalil fayllari uchun ommaviy URL yo‘q: har bir ko‘rish ruxsat bilan va audit jurnaliga yoziladi.
// =====================================================================
import { randomUUID } from 'node:crypto'
import type { Ctx, Queryable } from './db'
import { HttpError, isUuid } from './http'

export interface BlobStore {
  set(key: string, data: ArrayBuffer, opts?: { metadata?: Record<string, unknown> }): Promise<unknown>
  get(key: string, opts: { type: 'arrayBuffer' }): Promise<ArrayBuffer | null>
  getMetadata(key: string): Promise<{ metadata: Record<string, unknown> } | null>
  delete(key: string): Promise<unknown>
  list(opts: { prefix: string }): Promise<{ blobs: { key: string }[] }>
}
export type Stores = { evidence: BlobStore; media: BlobStore }

export const CHUNK = 4 * 1024 * 1024

export const EVIDENCE_TYPES: Record<string, { ext: string; maxBytes: number }> = {
  'image/jpeg': { ext: 'jpg', maxBytes: 10 * 1024 * 1024 },
  'image/png': { ext: 'png', maxBytes: 10 * 1024 * 1024 },
  'image/webp': { ext: 'webp', maxBytes: 10 * 1024 * 1024 },
  'application/pdf': { ext: 'pdf', maxBytes: 20 * 1024 * 1024 },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: 'docx', maxBytes: 20 * 1024 * 1024 },
  'audio/mpeg': { ext: 'mp3', maxBytes: 25 * 1024 * 1024 },
  'video/mp4': { ext: 'mp4', maxBytes: 50 * 1024 * 1024 },
}

const MEDIA_TYPES: Record<string, Record<string, string>> = {
  media: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' },
  branding: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
}
const MEDIA_MAX = { media: 4 * 1024 * 1024, branding: 2 * 1024 * 1024 }

/** Fayl imzosi (magic bytes) e’lon qilingan turga mosmi */
export function signatureMatches(type: string, b: Uint8Array): boolean {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to))
  switch (type) {
    case 'image/jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    case 'image/png':
      return b[0] === 0x89 && ascii(1, 4) === 'PNG'
    case 'image/webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
    case 'application/pdf':
      return ascii(0, 5) === '%PDF-'
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04
    case 'video/mp4':
      return ascii(4, 8) === 'ftyp'
    case 'audio/mpeg':
      return ascii(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)
    default:
      return false
  }
}

const toArrayBuffer = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer

async function scalar<T>(c: Queryable, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await c.query<{ v: T }>(sql, params)
  return rows[0]?.v as T
}

// ---------------------------------------------------------------------
// Dalil yuklash (murojaat egasi)
// ---------------------------------------------------------------------
export async function uploadEvidencePart(c: Queryable, ctx: Ctx, stores: Stores, url: URL, chunk: Uint8Array) {
  if (!ctx.userId) throw new HttpError('AUTH_REQUIRED', 401)
  const complaintId = url.searchParams.get('complaint_id')
  const type = url.searchParams.get('file_type') ?? ''
  const size = Number(url.searchParams.get('file_size'))
  const part = Number(url.searchParams.get('part'))
  const parts = Number(url.searchParams.get('parts'))
  const spec = EVIDENCE_TYPES[type]
  if (!isUuid(complaintId)) throw new HttpError('INVALID_COMPLAINT')
  if (!spec) throw new HttpError('UNSUPPORTED_TYPE')
  if (!(Number.isInteger(size) && size > 0 && size <= spec.maxBytes)) throw new HttpError('FILE_TOO_LARGE')
  if (parts !== Math.ceil(size / CHUNK) || !Number.isInteger(part) || part < 0 || part >= parts) throw new HttpError('INVALID_PART')
  const expected = part < parts - 1 ? CHUNK : size - CHUNK * (parts - 1)
  if (chunk.byteLength !== expected) throw new HttpError('INVALID_PART')

  if ((await scalar<boolean>(c, 'select public.is_my_complaint($1) as v', [complaintId])) !== true) throw new HttpError('NOT_FOUND', 404)

  let attachmentId = url.searchParams.get('attachment_id')
  if (part === 0) {
    if (!signatureMatches(type, chunk.subarray(0, 16))) throw new HttpError('FILE_SIGNATURE_MISMATCH', 422)
    const max = await scalar<number>(c, `select private.setting_int('max_attachments', 10) as v`)
    const count = await scalar<number>(c, `select count(*)::int as v from public.complaint_attachments where complaint_id = $1`, [complaintId])
    if (count >= max) throw new HttpError('TOO_MANY_FILES')
    attachmentId = randomUUID()
    // Asl fayl nomi saqlanmaydi (unda shaxsiy ma’lumot bo‘lishi mumkin)
    await c.query(
      `insert into public.complaint_attachments (id, complaint_id, storage_path, file_name, file_type, file_size, scan_status)
       values ($1, $2, $3, $4, $5, $6, 'uploading')`,
      [attachmentId, complaintId, `${complaintId}/${attachmentId}`, `dalil-${count + 1}.${spec.ext}`, type, size],
    )
  } else {
    if (!isUuid(attachmentId)) throw new HttpError('INVALID_ATTACHMENT')
    const { rows } = await c.query<{ scan_status: string; file_type: string; file_size: string }>(
      `select scan_status, file_type, file_size::text from public.complaint_attachments where id = $1 and complaint_id = $2`,
      [attachmentId, complaintId],
    )
    const a = rows[0]
    if (!a || a.scan_status !== 'uploading' || a.file_type !== type || Number(a.file_size) !== size) throw new HttpError('INVALID_ATTACHMENT')
  }

  const prefix = `${complaintId}/${attachmentId}`
  await stores.evidence.set(`${prefix}/${String(part).padStart(3, '0')}`, toArrayBuffer(chunk), { metadata: { size: chunk.byteLength } })

  if (part < parts - 1) return { attachment_id: attachmentId, part }

  // Oxirgi bo‘lak: barcha bo‘laklar joyida ekanini tekshirib, faylni ro‘yxatga olish
  const { blobs } = await stores.evidence.list({ prefix: `${prefix}/` })
  if (blobs.length !== parts) throw new HttpError('UPLOAD_INCOMPLETE')
  const { rows } = await c.query(
    `update public.complaint_attachments set scan_status = 'pending' where id = $1
     returning id, file_name, file_type, file_size, scan_status, to_json(created_at) #>> '{}' as created_at`,
    [attachmentId],
  )
  // Yuklovchi identifikatori audit jurnaliga yozilmaydi
  await c.query(
    `insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
     values (null, 'evidence.uploaded', 'complaint_evidence', $1, $2::jsonb)`,
    [complaintId, JSON.stringify({ file_type: type, size, scan: 'pending' })],
  )
  return { attachment: rows[0] }
}

/** Yuklash to‘xtasa — chala faylni o‘chirish */
export async function abortEvidence(c: Queryable, ctx: Ctx, stores: Stores, attachmentId: unknown) {
  if (!ctx.userId) throw new HttpError('AUTH_REQUIRED', 401)
  if (!isUuid(attachmentId)) throw new HttpError('INVALID_ATTACHMENT')
  const { rows } = await c.query<{ complaint_id: string; storage_path: string }>(
    `select complaint_id, storage_path from public.complaint_attachments where id = $1 and scan_status = 'uploading'`,
    [attachmentId],
  )
  const a = rows[0]
  if (!a || (await scalar<boolean>(c, 'select public.is_my_complaint($1) as v', [a.complaint_id])) !== true) throw new HttpError('NOT_FOUND', 404)
  await deletePrefix(stores.evidence, `${a.storage_path}/`)
  await c.query('delete from public.complaint_attachments where id = $1', [attachmentId])
  return { ok: true }
}

export async function deletePrefix(store: BlobStore, prefix: string) {
  const { blobs } = await store.list({ prefix })
  for (const b of blobs) await store.delete(b.key)
}

// ---------------------------------------------------------------------
// Dalilni ko‘rish (ruxsatli xodim yoki murojaat egasi) — bo‘lakma-bo‘lak
// ---------------------------------------------------------------------
export async function viewEvidencePart(c: Queryable, ctx: Ctx, stores: Stores, url: URL): Promise<Response> {
  if (!ctx.userId) throw new HttpError('AUTH_REQUIRED', 401)
  const id = url.searchParams.get('id')
  const part = Number(url.searchParams.get('part') ?? 0)
  if (!isUuid(id) || !Number.isInteger(part) || part < 0) throw new HttpError('INVALID_ATTACHMENT')
  const { rows } = await c.query<{ complaint_id: string; storage_path: string; scan_status: string; file_type: string; file_size: string; file_name: string }>(
    `select complaint_id, storage_path, scan_status, file_type, file_size::text, file_name from public.complaint_attachments where id = $1`,
    [id],
  )
  const a = rows[0]
  if (!a || a.scan_status === 'uploading') throw new HttpError('NOT_FOUND', 404)
  if (a.scan_status === 'rejected') throw new HttpError('FILE_REJECTED', 403)
  const access = await c.query<{ staff: boolean; owner: boolean }>(
    'select public.can_view_evidence($1) as staff, public.is_my_complaint($1) as owner',
    [a.complaint_id],
  )
  const { staff, owner } = access.rows[0] ?? { staff: false, owner: false }
  if (staff !== true && owner !== true) throw new HttpError('NOT_FOUND', 404)

  const parts = Math.ceil(Number(a.file_size) / CHUNK)
  if (part >= parts) throw new HttpError('INVALID_PART')
  const data = await stores.evidence.get(`${a.storage_path}/${String(part).padStart(3, '0')}`, { type: 'arrayBuffer' })
  if (!data) throw new HttpError('FILE_NOT_FOUND', 404)

  if (part === 0) {
    await c.query(
      `insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
       values ($1, 'evidence.viewed', 'complaint_evidence', $2, $3::jsonb)`,
      [staff === true ? ctx.userId : null, a.complaint_id, JSON.stringify({ attachment_id: id, by_owner: staff !== true })],
    )
  }
  return new Response(data, {
    headers: {
      'content-type': a.file_type,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-parts': String(parts),
      'x-file-name': a.file_name,
      'access-control-expose-headers': 'x-parts, x-file-name',
    },
  })
}

// ---------------------------------------------------------------------
// Media (yangilik muqovalari, kutubxona PDF’lari, logotiplar)
// ---------------------------------------------------------------------
export async function uploadMedia(c: Queryable, ctx: Ctx, stores: Stores, url: URL, body: Uint8Array) {
  if (!ctx.userId) throw new HttpError('AUTH_REQUIRED', 401)
  const bucket = url.searchParams.get('bucket') === 'branding' ? 'branding' : 'media'
  const type = url.searchParams.get('type') ?? ''
  const ext = MEDIA_TYPES[bucket][type]
  if (!ext) throw new HttpError('UNSUPPORTED_TYPE')
  if (body.byteLength === 0 || body.byteLength > MEDIA_MAX[bucket]) throw new HttpError('FILE_TOO_LARGE')
  if (!signatureMatches(type, body.subarray(0, 16))) throw new HttpError('FILE_SIGNATURE_MISMATCH', 422)
  const allowed = await scalar<boolean>(
    c,
    bucket === 'branding'
      ? `select private.has_permission('settings.manage') as v`
      : `select (private.has_permission('news.manage') or private.has_permission('articles.manage') or private.has_permission('surveys.manage')) as v`,
  )
  if (!allowed) throw new HttpError('FORBIDDEN', 403)
  const key = `${bucket}/${randomUUID()}.${ext}`
  await stores.media.set(key, toArrayBuffer(body), { metadata: { type, size: body.byteLength } })
  await c.query(`select private.log_audit('media.uploaded', 'media', $1)`, [key])
  return { url: `/media/${key}` }
}

export async function serveMedia(stores: Stores, path: string): Promise<Response> {
  const key = path.replace(/^\/media\//, '')
  if (!/^(media|branding)\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/.test(key)) return new Response('Not found', { status: 404 })
  const [data, meta] = await Promise.all([stores.media.get(key, { type: 'arrayBuffer' }), stores.media.getMetadata(key)])
  if (!data) return new Response('Not found', { status: 404 })
  return new Response(data, {
    headers: {
      'content-type': String(meta?.metadata?.type ?? 'application/octet-stream'),
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  })
}

// ---------------------------------------------------------------------
// In-memory saqlash (lokal ishlab chiqish va testlar uchun)
// ---------------------------------------------------------------------
export function memoryStore(): BlobStore {
  const m = new Map<string, { data: ArrayBuffer; metadata: Record<string, unknown> }>()
  return {
    async set(key, data, opts) {
      m.set(key, { data: data.slice(0), metadata: opts?.metadata ?? {} })
    },
    async get(key) {
      return m.get(key)?.data.slice(0) ?? null
    },
    async getMetadata(key) {
      const v = m.get(key)
      return v ? { metadata: v.metadata } : null
    },
    async delete(key) {
      m.delete(key)
    },
    async list({ prefix }) {
      return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((key) => ({ key })) }
    },
  }
}
