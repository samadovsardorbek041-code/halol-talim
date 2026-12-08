// =====================================================================
// Autentifikatsiya: ro‘yxatdan o‘tish, kirish, sessiyalar, parol, TOTP (MFA)
// ---------------------------------------------------------------------
// * Sessiya tokeni faqat httpOnly cookie’da; bazada SHA-256 xeshi.
// * Kirish urinishlari e-pochta va IP bo‘yicha cheklanadi (HMAC xesh bilan).
// * Parolni unutganlar uchun: administrator bir martalik havola yaratadi.
// * Administrator paroli kodda yo‘q: BOOTSTRAP_ADMIN_EMAIL faqat birinchi
//   super_admin’ni tayinlash uchun (tizimda super_admin bo‘lmasa) ishlaydi.
// =====================================================================
import {
  base32Encode, decrypt, deriveKey, DUMMY_HASH, encrypt, hashPassword, hmacHex,
  randomToken, sha256Hex, verifyPassword, verifyTotp,
} from './crypto'
import { randomBytes } from 'node:crypto'
import type { Ctx, Queryable } from './db'
import { ANON } from './db'
import { HttpError, isUuid, parseCookies, serializeCookie, str } from './http'

export type AppEnv = {
  appSecret: string
  secureCookies: boolean
  bootstrapAdminEmail?: string
  aiApiKey?: string
  aiModel?: string
  aiApiUrl?: string
}

const SESSION_DAYS = 7
const LOGIN_WINDOW_MIN = 15
const MAX_EMAIL_FAILURES = 5
const MAX_IP_FAILURES = 30
const MAX_REGISTRATIONS_PER_IP_HOUR = 10
const MAX_MFA_FAILURES = 5

export const cookieName = (env: AppEnv) => (env.secureCookies ? '__Host-ht_session' : 'ht_session')

export type Session = Ctx & { email: string | null; mustChangePassword: boolean; createdAt: string | null; stale: boolean }

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const NAME_RE = /^[\p{L}][\p{L}\s‘’ʻʼ'`-]*$/u
const PHONE_RE = /^\+998\d{9}$/

export function passwordMeetsPolicy(pw: string) {
  const common = ['password', 'parol123', '1234567890', 'qwerty1234', 'qwertyuiop', '12345678910', 'admin12345', 'iloveyou12']
  return (
    typeof pw === 'string' && pw.length >= 10 && pw.length <= 128 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw) &&
    !common.includes(pw.toLowerCase()) && !/^(.)\1+$/.test(pw)
  )
}

const keys = new Map<string, Buffer>()
function key(env: AppEnv, label: string) {
  const k = `${label}`
  if (!keys.has(k)) keys.set(k, deriveKey(env.appSecret, label))
  return keys.get(k)!
}
export const userRefFor = (env: AppEnv, userId: string) => hmacHex(key(env, 'identity'), userId)
const rateHash = (env: AppEnv, v: string) => hmacHex(key(env, 'rate'), v)

// ---------------------------------------------------------------------
// Sessiya
// ---------------------------------------------------------------------
export async function loadSession(c: Queryable, req: Request, env: AppEnv): Promise<Session> {
  const token = parseCookies(req.headers.get('cookie'))[cookieName(env)]
  const anon: Session = { ...ANON, email: null, mustChangePassword: false, createdAt: null, stale: Boolean(token) }
  if (!token || token.length > 100) return anon
  const { rows } = await c.query<{ id: string; user_id: string; aal: 'aal1' | 'aal2'; email: string; must_change_password: boolean; created_at: string; touch: boolean }>(
    `select s.id, s.user_id, s.aal, u.email, u.must_change_password, to_json(u.created_at) #>> '{}' as created_at,
            (now() - s.last_seen_at > interval '10 minutes') as touch
     from auth.sessions s join auth.users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [sha256Hex(token)],
  )
  const s = rows[0]
  if (!s) return anon
  if (s.touch) {
    await c.query('update auth.sessions set last_seen_at = now() where id = $1', [s.id])
  }
  return {
    userId: s.user_id, aal: s.aal, userRef: userRefFor(env, s.user_id), sessionId: s.id,
    email: s.email, mustChangePassword: s.must_change_password, createdAt: s.created_at, stale: false,
  }
}

async function createSession(c: Queryable, env: AppEnv, userId: string, aal: 'aal1' | 'aal2' = 'aal1') {
  const token = randomToken(32)
  await c.query(
    `insert into auth.sessions (user_id, token_hash, aal, expires_at) values ($1, $2, $3, now() + make_interval(days => $4))`,
    [userId, sha256Hex(token), aal, SESSION_DAYS],
  )
  return serializeCookie(cookieName(env), token, { maxAge: SESSION_DAYS * 86400, secure: env.secureCookies })
}

export const clearCookie = (env: AppEnv) => serializeCookie(cookieName(env), '', { maxAge: 0, secure: env.secureCookies })

export async function sessionPayload(c: Queryable, s: Session) {
  if (!s.userId) return { user: null, aal: null, factors: [] }
  const { rows } = await c.query<{ id: string; status: string; friendly_name: string; created_at: string }>(
    `select id, status, friendly_name, to_json(created_at) #>> '{}' as created_at from auth.mfa_factors where user_id = $1 order by created_at`,
    [s.userId],
  )
  return {
    user: { id: s.userId, email: s.email, must_change_password: s.mustChangePassword, created_at: s.createdAt },
    aal: s.aal,
    factors: rows,
  }
}

// ---------------------------------------------------------------------
// Cheklovlar
// ---------------------------------------------------------------------
async function countEvents(c: Queryable, kind: string, keyHash: string, minutes: number, onlyFailures = true) {
  const { rows } = await c.query<{ n: number }>(
    `select count(*)::int as n from auth.rate_events
     where kind = $1 and key_hash = $2 and created_at > now() - make_interval(mins => $3)
       ${onlyFailures ? `and not success and created_at > coalesce((select max(created_at) from auth.rate_events
            where kind = $1 and key_hash = $2 and success), '-infinity'::timestamptz)` : ''}`,
    [kind, keyHash, minutes],
  )
  return rows[0]?.n ?? 0
}

const recordEvent = (c: Queryable, kind: string, keyHash: string, success: boolean) =>
  c.query('insert into auth.rate_events (kind, key_hash, success) values ($1, $2, $3)', [kind, keyHash, success])

/** BOOTSTRAP_ADMIN_EMAIL: tizimda super_admin yo‘q bo‘lsa, shu e-pochta egasiga beriladi */
async function maybeBootstrapAdmin(c: Queryable, env: AppEnv, userId: string, email: string) {
  const target = env.bootstrapAdminEmail?.trim().toLowerCase()
  if (!target || target !== email) return
  const { rows } = await c.query<{ id: string }>(
    `insert into public.user_roles (user_id, role_id)
     select $1, r.id from public.roles r
     where r.name = 'super_admin'
       and not exists (select 1 from public.user_roles ur where ur.role_id = r.id)
     returning id`,
    [userId],
  )
  if (rows.length) {
    await c.query(
      `insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
       values ($1::uuid, 'role.bootstrap', 'user_role', $1::text, '{"role":"super_admin"}'::jsonb)`,
      [userId],
    )
  }
}

// ---------------------------------------------------------------------
// Endpointlar
// ---------------------------------------------------------------------
export type AuthResult = { body: unknown; status?: number; cookie?: string }

export async function register(c: Queryable, env: AppEnv, body: Record<string, unknown>, ip: string): Promise<AuthResult> {
  const email = str(body.email, 254).trim().toLowerCase()
  const password = str(body.password, 200)
  const d = (body.data ?? {}) as Record<string, unknown>
  const first = str(d.first_name, 60).trim()
  const last = str(d.last_name, 60).trim()
  const patronymic = str(d.patronymic, 60).trim()
  const phone = str(d.phone, 20).trim()
  if (!EMAIL_RE.test(email)) throw new HttpError('INVALID_EMAIL')
  if (!passwordMeetsPolicy(password)) throw new HttpError('WEAK_PASSWORD')
  if (!NAME_RE.test(first) || !NAME_RE.test(last) || (patronymic && !NAME_RE.test(patronymic))) throw new HttpError('INVALID_NAME')
  if (phone && !PHONE_RE.test(phone)) throw new HttpError('INVALID_PHONE')
  for (const k of ['university_id', 'faculty_id', 'direction_id', 'group_id', 'education_type_id']) {
    if (d[k] !== undefined && d[k] !== null && d[k] !== '' && !isUuid(d[k])) throw new HttpError('INVALID_INPUT')
  }
  if (d.terms_accepted !== true && d.terms_accepted !== 'true') throw new HttpError('TERMS_REQUIRED')

  const ipHash = rateHash(env, `ip:${ip}`)
  if ((await countEvents(c, 'register_ip', ipHash, 60, false)) >= MAX_REGISTRATIONS_PER_IP_HOUR) throw new HttpError('TOO_MANY_REGISTRATIONS', 429)

  const exists = await c.query('select 1 from auth.users where email = $1', [email])
  if (exists.rows.length) throw new HttpError('USER_EXISTS', 409)

  const meta = {
    first_name: first, last_name: last, patronymic: patronymic || null, phone: phone || null,
    university_id: d.university_id || null, faculty_id: d.faculty_id || null, direction_id: d.direction_id || null,
    group_id: d.group_id || null, education_type_id: d.education_type_id || null,
    course: String(d.course ?? ''), locale: ['uz', 'ru', 'en'].includes(String(d.locale)) ? d.locale : 'uz',
    terms_accepted: 'true',
  }
  const { rows } = await c.query<{ id: string }>(
    'insert into auth.users (email, password_hash, raw_user_meta_data) values ($1, $2, $3::jsonb) returning id',
    [email, await hashPassword(password), JSON.stringify(meta)],
  )
  const userId = rows[0].id
  await recordEvent(c, 'register_ip', ipHash, true)
  await maybeBootstrapAdmin(c, env, userId, email)
  return { body: { ok: true }, cookie: await createSession(c, env, userId) }
}

export async function login(c: Queryable, env: AppEnv, body: Record<string, unknown>, ip: string): Promise<AuthResult> {
  const email = str(body.email, 254).trim().toLowerCase()
  const password = str(body.password, 200)
  const emailHash = rateHash(env, `email:${email}`)
  const ipHash = rateHash(env, `ip:${ip}`)
  if (
    (await countEvents(c, 'login_email', emailHash, LOGIN_WINDOW_MIN)) >= MAX_EMAIL_FAILURES ||
    (await countEvents(c, 'login_ip', ipHash, LOGIN_WINDOW_MIN)) >= MAX_IP_FAILURES
  ) {
    return { body: { error: 'LOGIN_LOCKED' }, status: 429 }
  }
  const { rows } = await c.query<{ id: string; password_hash: string }>('select id, password_hash from auth.users where email = $1', [email])
  const user = rows[0]
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH)
  if (!user || !ok || !password) {
    await recordEvent(c, 'login_email', emailHash, false)
    await recordEvent(c, 'login_ip', ipHash, false)
    return { body: { error: 'INVALID_CREDENTIALS' }, status: 400 }
  }
  await recordEvent(c, 'login_email', emailHash, true)
  await c.query('update auth.users set last_sign_in_at = now() where id = $1', [user.id])
  await maybeBootstrapAdmin(c, env, user.id, email)
  return { body: { ok: true }, cookie: await createSession(c, env, user.id) }
}

export async function logout(c: Queryable, env: AppEnv, s: Session, body: Record<string, unknown> = {}): Promise<AuthResult> {
  if (s.userId && body.scope === 'global') await c.query('delete from auth.sessions where user_id = $1', [s.userId])
  else if (s.sessionId) await c.query('delete from auth.sessions where id = $1', [s.sessionId])
  return { body: { ok: true }, cookie: clearCookie(env) }
}

function requireUser(s: Session): asserts s is Session & { userId: string } {
  if (!s.userId) throw new HttpError('AUTH_REQUIRED', 401)
}

export async function changePassword(c: Queryable, env: AppEnv, s: Session, body: Record<string, unknown>): Promise<AuthResult> {
  requireUser(s)
  const current = str(body.current_password, 200)
  const next = str(body.password, 200)
  if (!passwordMeetsPolicy(next)) throw new HttpError('WEAK_PASSWORD')
  const { rows } = await c.query<{ password_hash: string }>('select password_hash from auth.users where id = $1', [s.userId])
  if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) return { body: { error: 'INVALID_CURRENT_PASSWORD' }, status: 400 }
  await c.query('update auth.users set password_hash = $2, must_change_password = false where id = $1', [s.userId, await hashPassword(next)])
  await c.query('delete from auth.sessions where user_id = $1 and id <> $2', [s.userId, s.sessionId])
  return { body: { ok: true } }
}

export async function changeEmail(c: Queryable, env: AppEnv, s: Session, body: Record<string, unknown>): Promise<AuthResult> {
  requireUser(s)
  const email = str(body.email, 254).trim().toLowerCase()
  const password = str(body.password, 200)
  if (!EMAIL_RE.test(email)) throw new HttpError('INVALID_EMAIL')
  const { rows } = await c.query<{ password_hash: string }>('select password_hash from auth.users where id = $1', [s.userId])
  if (!rows[0] || !(await verifyPassword(password, rows[0].password_hash))) return { body: { error: 'INVALID_CURRENT_PASSWORD' }, status: 400 }
  const taken = await c.query('select 1 from auth.users where email = $1 and id <> $2', [email, s.userId])
  if (taken.rows.length) throw new HttpError('USER_EXISTS', 409)
  await c.query('update auth.users set email = $2 where id = $1', [s.userId, email])
  return { body: { ok: true } }
}

/** Administrator bergan havola orqali yangi parol o‘rnatish */
export async function resetWithToken(c: Queryable, env: AppEnv, body: Record<string, unknown>, ip: string): Promise<AuthResult> {
  const token = str(body.token, 100)
  const password = str(body.password, 200)
  const ipHash = rateHash(env, `ip:${ip}`)
  if ((await countEvents(c, 'reset_ip', ipHash, 60)) >= 20) return { body: { error: 'TOO_MANY_ATTEMPTS' }, status: 429 }
  if (!passwordMeetsPolicy(password)) throw new HttpError('WEAK_PASSWORD')
  const { rows } = await c.query<{ id: string; user_id: string }>(
    `select id, user_id from auth.password_reset_tokens where token_hash = $1 and used_at is null and expires_at > now()`,
    [sha256Hex(token)],
  )
  const t = rows[0]
  if (!t) {
    await recordEvent(c, 'reset_ip', ipHash, false)
    return { body: { error: 'RESET_LINK_INVALID' }, status: 400 }
  }
  await c.query('update auth.password_reset_tokens set used_at = now() where id = $1', [t.id])
  await c.query('update auth.users set password_hash = $2, must_change_password = false where id = $1', [t.user_id, await hashPassword(password)])
  await c.query('delete from auth.sessions where user_id = $1', [t.user_id])
  await c.query(
    `insert into public.audit_logs (actor_id, action, entity_type, entity_id) values ($1::uuid, 'password.reset_completed', 'profile', $1::text)`,
    [t.user_id],
  )
  return { body: { ok: true }, cookie: await createSession(c, env, t.user_id) }
}

/** Faqat users.manage huquqi bor xodim. Xodim (talaba bo‘lmagan) hisobi uchun — faqat super_admin. */
export async function createResetLink(c: Queryable, env: AppEnv, s: Session, body: Record<string, unknown>, origin: string): Promise<AuthResult> {
  requireUser(s)
  const target = body.user_id
  if (!isUuid(target)) throw new HttpError('INVALID_INPUT')
  const { rows } = await c.query<{ allowed: boolean; is_staff: boolean; is_super: boolean; exists: boolean }>(
    `select private.has_permission('users.manage') as allowed,
            exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                    where ur.user_id = $1::uuid and r.name <> 'student') as is_staff,
            private.has_role('super_admin') as is_super,
            exists (select 1 from auth.users where id = $1::uuid) as exists`,
    [target],
  )
  const r = rows[0]
  if (!r?.allowed) throw new HttpError('FORBIDDEN', 403)
  if (!r.exists) throw new HttpError('NOT_FOUND', 404)
  if (r.is_staff && !r.is_super) throw new HttpError('FORBIDDEN', 403)
  if (target === s.userId) throw new HttpError('CANNOT_CHANGE_SELF')

  const token = randomToken(32)
  await c.query('delete from auth.password_reset_tokens where user_id = $1 and used_at is null', [target])
  await c.query(
    `insert into auth.password_reset_tokens (user_id, token_hash, created_by, expires_at) values ($1, $2, $3, now() + interval '24 hours')`,
    [target, sha256Hex(token), s.userId],
  )
  await c.query(`select private.log_audit('password.reset_link_created', 'profile', $1::text)`, [target])
  return { body: { url: `${origin}/parolni-tiklash#token=${token}`, expires_in_hours: 24 } }
}

// ---------------------------------------------------------------------
// MFA (TOTP)
// ---------------------------------------------------------------------
export async function mfaEnroll(c: Queryable, env: AppEnv, s: Session): Promise<AuthResult> {
  requireUser(s)
  const verified = await c.query(`select 1 from auth.mfa_factors where user_id = $1 and status = 'verified'`, [s.userId])
  if (verified.rows.length) throw new HttpError('MFA_ALREADY_ENROLLED', 409)
  await c.query(`delete from auth.mfa_factors where user_id = $1 and status = 'unverified'`, [s.userId])
  const secret = randomBytes(20)
  const { rows } = await c.query<{ id: string }>(
    `insert into auth.mfa_factors (user_id, secret_enc) values ($1, $2) returning id`,
    [s.userId, encrypt(key(env, 'mfa'), secret)],
  )
  const b32 = base32Encode(secret)
  const label = encodeURIComponent(`HALOL TA’LIM:${s.email ?? ''}`)
  const uri = `otpauth://totp/${label}?secret=${b32}&issuer=${encodeURIComponent('HALOL TA’LIM')}&algorithm=SHA1&digits=6&period=30`
  return { body: { id: rows[0].id, secret: b32, uri } }
}

export async function mfaVerify(c: Queryable, env: AppEnv, s: Session, body: Record<string, unknown>, nowMs: number): Promise<AuthResult> {
  requireUser(s)
  const factorId = body.factor_id
  const code = str(body.code, 10).replace(/\s+/g, '')
  if (!isUuid(factorId)) throw new HttpError('INVALID_INPUT')
  const userHash = rateHash(env, `mfa:${s.userId}`)
  if ((await countEvents(c, 'mfa_user', userHash, 5)) >= MAX_MFA_FAILURES) return { body: { error: 'TOO_MANY_ATTEMPTS' }, status: 429 }
  const { rows } = await c.query<{ id: string; secret_enc: string; status: string; last_used_step: string | null }>(
    `select id, secret_enc, status, last_used_step::text from auth.mfa_factors where id = $1 and user_id = $2`,
    [factorId, s.userId],
  )
  const f = rows[0]
  if (!f) throw new HttpError('NOT_FOUND', 404)
  const step = verifyTotp(decrypt(key(env, 'mfa'), f.secret_enc), code, nowMs, f.last_used_step === null ? null : Number(f.last_used_step))
  if (step === null) {
    await recordEvent(c, 'mfa_user', userHash, false)
    return { body: { error: 'INVALID_MFA_CODE' }, status: 400 }
  }
  await recordEvent(c, 'mfa_user', userHash, true)
  await c.query(`update auth.mfa_factors set status = 'verified', last_used_step = $2 where id = $1`, [f.id, step])
  await c.query(`update auth.sessions set aal = 'aal2' where id = $1`, [s.sessionId])
  return { body: { ok: true } }
}

export async function mfaUnenroll(c: Queryable, s: Session, body: Record<string, unknown>): Promise<AuthResult> {
  requireUser(s)
  if (!isUuid(body.factor_id)) throw new HttpError('INVALID_INPUT')
  const { rows } = await c.query<{ status: string }>('select status from auth.mfa_factors where id = $1 and user_id = $2', [body.factor_id, s.userId])
  if (!rows[0]) throw new HttpError('NOT_FOUND', 404)
  if (rows[0].status === 'verified' && s.aal !== 'aal2') throw new HttpError('MFA_REQUIRED', 403)
  await c.query('delete from auth.mfa_factors where id = $1', [body.factor_id])
  await c.query(`update auth.sessions set aal = 'aal1' where user_id = $1`, [s.userId])
  await c.query(`select private.log_audit('mfa.unenrolled', 'profile', $1::text)`, [s.userId])
  return { body: { ok: true } }
}

export async function deleteAccount(c: Queryable, env: AppEnv, s: Session, body: Record<string, unknown>): Promise<AuthResult> {
  requireUser(s)
  if (body.confirm !== 'DELETE') throw new HttpError('CONFIRMATION_REQUIRED')
  const { rows } = await c.query<{ is_super: boolean }>(`select private.has_role('super_admin') as is_super`)
  if (rows[0]?.is_super) throw new HttpError('ADMIN_ACCOUNT_DELETE_FORBIDDEN', 403)
  await c.query('select public.prepare_account_deletion()')
  await c.query('delete from auth.users where id = $1', [s.userId])
  return { body: { ok: true }, cookie: clearCookie(env) }
}
