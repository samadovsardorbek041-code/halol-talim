/**
 * Server API xavfsizlik testlari: haqiqiy PostgreSQL (PGlite) + barcha migratsiyalar + createApp.
 * Brauzer qila oladigan hamma narsa shu yerda HTTP so‘rovlar orqali tekshiriladi.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { Agent, clock, createTestEnv, expectError, registerAgent, staffAgent, STRONG } from './harness'
import { base32Decode, hotp, totpStep } from '../../server/crypto'

let env: Awaited<ReturnType<typeof createTestEnv>>
let A: Agent, B: Agent, anon: Agent
let reviewer: Awaited<ReturnType<typeof staffAgent>>
let admin: Awaited<ReturnType<typeof staffAgent>>
let privacy: Awaited<ReturnType<typeof staffAgent>>
let coordinator: Awaited<ReturnType<typeof staffAgent>>
let facultyId: string, directionId: string, categoryId: string, studentAId: string

async function submit(agent: Agent, privacy_level: 'confidential' | 'unnamed', extra: Record<string, unknown> = {}) {
  return agent.rpc<{ id: string; tracking_code: string }>('submit_complaint', {
    p_payload: {
      category_id: categoryId,
      faculty_id: facultyId,
      direction_id: directionId,
      subject: 'Oliy matematika',
      description: 'Guruhimizdagi Telegram kanalida mustaqil ishlarni pul evaziga yozib berish taklif qilinmoqda.',
      information_source_type: 'witnessed',
      occurrence: 'repeated',
      privacy_level,
      ...extra,
    },
  })
}

beforeAll(async () => {
  env = await createTestEnv()
  const { pg, app } = env
  const uni = await pg.query<{ id: string }>(`select id from public.universities limit 1`)
  facultyId = (await pg.query<{ id: string }>(`insert into public.faculties (university_id, name) values ($1, 'Test fakulteti') returning id`, [uni.rows[0].id])).rows[0].id
  directionId = (await pg.query<{ id: string }>(`insert into public.directions (faculty_id, name, direction_code) values ($1, 'Axborot tizimlari', '60610200') returning id`, [facultyId])).rows[0].id
  categoryId = (await pg.query<{ id: string }>(`select id from public.complaint_categories where code = 'paid_work_preparing'`)).rows[0].id

  const meta = { faculty_id: facultyId, direction_id: directionId, course: 2, phone: '+998901234567' }
  A = await registerAgent(app, 'alisher@example.com', { ...meta, first_name: 'Alisher' })
  studentAId = (await A.call('GET', '/api/auth/session')).user.id
  B = await registerAgent(app, 'barno@example.com', meta)
  anon = new Agent(app)
  reviewer = await staffAgent(env, 'reviewer@example.com', ['case_reviewer'])
  admin = await staffAgent(env, 'admin@example.com', ['university_admin'])
  privacy = await staffAgent(env, 'privacy@example.com', ['privacy_officer'])
  coordinator = await staffAgent(env, 'coord@example.com', ['youth_coordinator'])
}, 120_000)

describe('Ro‘yxatdan o‘tish va kirish', () => {
  it('ro‘yxatdan o‘tganda profil va student roli yaratiladi, parol ochiq saqlanmaydi', async () => {
    const rows = await A.select('profiles')
    expect(rows).toHaveLength(1) // faqat o‘z profili
    expect(rows[0]).toMatchObject({ first_name: 'Alisher', phone: '+998901234567', course: 2, faculty_id: facultyId })
    const access = await A.rpc<{ roles: string[] }>('my_access')
    expect(access.roles).toEqual(['student'])
    const u = await env.pg.query<{ password_hash: string }>(`select password_hash from auth.users where email = 'alisher@example.com'`)
    expect(u.rows[0].password_hash).toMatch(/^scrypt\$/)
    expect(u.rows[0].password_hash).not.toContain(STRONG)
  })

  it('zaif parol, takroriy e-pochta va shartlarsiz ro‘yxat rad etiladi', async () => {
    const a = new Agent(env.app)
    await expectError(a.call('POST', '/api/auth/register', { email: 'x1@example.com', password: 'qwerty', data: { first_name: 'A', last_name: 'B', terms_accepted: true } }), 'WEAK_PASSWORD')
    await expectError(a.call('POST', '/api/auth/register', { email: 'alisher@example.com', password: STRONG, data: { first_name: 'A', last_name: 'B', terms_accepted: true } }), 'USER_EXISTS')
    await expectError(a.call('POST', '/api/auth/register', { email: 'x2@example.com', password: STRONG, data: { first_name: 'A', last_name: 'B' } }), 'TERMS_REQUIRED')
  })

  it('kirish: to‘g‘ri parol bilan sessiya, noto‘g‘ri bilan xato; 5 xatodan keyin bloklanadi', async () => {
    const a = new Agent(env.app)
    await a.call('POST', '/api/auth/login', { email: 'barno@example.com', password: STRONG })
    expect((await a.call('GET', '/api/auth/session')).user.email).toBe('barno@example.com')
    await a.call('POST', '/api/auth/logout')
    expect((await a.call('GET', '/api/auth/session')).user).toBeNull()

    const bad = new Agent(env.app)
    for (let i = 0; i < 5; i++) await expectError(bad.call('POST', '/api/auth/login', { email: 'barno@example.com', password: 'Notogri-Parol-1' }), 'INVALID_CREDENTIALS')
    await expectError(bad.call('POST', '/api/auth/login', { email: 'barno@example.com', password: STRONG }), 'LOGIN_LOCKED')
  })

  it('mavjud bo‘lmagan e-pochta ham xuddi shunday xato beradi', async () => {
    await expectError(new Agent(env.app).call('POST', '/api/auth/login', { email: 'yoq@example.com', password: STRONG }), 'INVALID_CREDENTIALS')
  })

  it('talaba account_status ni o‘zgartira olmaydi, ismini o‘zgartira oladi', async () => {
    await expectError(A.db({ table: 'profiles', action: 'update', values: { account_status: 'active' }, filters: [['auth_user_id', 'eq', studentAId]] }), 'FORBIDDEN_COLUMN')
    await A.db({ table: 'profiles', action: 'update', values: { first_name: 'Alisher' }, filters: [['auth_user_id', 'eq', studentAId]] })
    // Boshqa birovning profilini o‘zgartirib bo‘lmaydi (0 ta qator)
    const r = await B.db({ table: 'profiles', action: 'update', values: { first_name: 'X' }, filters: [['auth_user_id', 'eq', studentAId]], returning: true })
    expect(r.data).toHaveLength(0)
  })

  it('noto‘g‘ri yo‘nalish-fakultet bog‘lanishi rad etiladi', async () => {
    await expectError(
      A.db({ table: 'profiles', action: 'update', values: { faculty_id: null }, filters: [['auth_user_id', 'eq', studentAId]] }),
      'DIRECTION_FACULTY_MISMATCH',
    )
  })

  it('CSRF: boshqa saytdan kelgan so‘rov rad etiladi', async () => {
    const res = await A.raw('POST', '/api/rpc/my_access', {}, { origin: 'https://evil.example' })
    expect(res.status).toBe(403)
  })
})

describe('Maxfiy murojaatlar', () => {
  let confidentialId: string
  let unnamedId: string

  it('murojaat noyob raqam bilan qabul qilinadi', async () => {
    const r = await submit(A, 'confidential')
    expect(r.tracking_code).toMatch(/^HT-\d{4}-[A-Z0-9]{6}$/)
    confidentialId = r.id
    unnamedId = (await submit(A, 'unnamed')).id
  })

  it('complaints jadvalida foydalanuvchi identifikatori yo‘q', async () => {
    const cols = await env.pg.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'complaints'`,
    )
    const names = cols.rows.map((c) => c.column_name)
    expect(names).not.toContain('user_id')
    expect(names).not.toContain('reporter_id')
  })

  it('"shaxsi ko‘rsatilmagan" rejimda user_id saqlanmaydi, faqat HMAC identifikator', async () => {
    const link = await env.pg.query<{ user_id: string | null; user_ref: string | null }>(
      `select user_id, user_ref from public.complaint_identity_links where complaint_id = $1`, [unnamedId],
    )
    expect(link.rows[0].user_id).toBeNull()
    expect(link.rows[0].user_ref).toMatch(/^[0-9a-f]{64}$/)
  })

  it('talaba complaints jadvalini o‘qiy olmaydi; maxfiy jadvallar API’da umuman yo‘q', async () => {
    expect(await A.select('complaints')).toHaveLength(0)
    for (const table of ['complaint_identity_links', 'survey_answers', 'survey_responses', 'users', 'sessions']) {
      await expectError(A.select(table), 'NOT_FOUND')
      await expectError(admin.select(table), 'NOT_FOUND')
    }
  })

  it('oq ro‘yxatda yo‘q funksiyalar chaqirilmaydi', async () => {
    await expectError(admin.rpc('retention_collect', { p_dry_run: false }), 'NOT_FOUND')
    await expectError(A.rpc('prepare_account_deletion'), 'NOT_FOUND')
    await expectError(A.rpc('pg_sleep', { seconds: 1 }), 'NOT_FOUND')
  })

  it('SQL injection: ustun va jadval nomlari oq ro‘yxatdan tashqarida rad etiladi', async () => {
    await expectError(A.select('news', { filters: [['title; drop table news', 'eq', 'x']] }), 'INVALID_COLUMN')
    await expectError(A.select('news', { select: 'id,(select password_hash from auth.users)' }), 'INVALID_SELECT')
    const r = await A.select('news', { filters: [['title', 'eq', "x' or '1'='1"]] })
    expect(r).toHaveLength(0)
  })

  it('talaba faqat o‘z murojaatlarini ko‘radi (ikkala rejimda ham)', async () => {
    const mine = await A.rpc<{ id: string }[]>('get_my_complaints')
    expect(mine.map((m) => m.id).sort()).toEqual([confidentialId, unnamedId].sort())
    expect(await B.rpc('get_my_complaints')).toHaveLength(0)
    await expectError(B.rpc('get_my_complaint', { p_id: confidentialId }), 'NOT_FOUND')
  })

  it('murojaat raqamining o‘zi yetarli emas: begona foydalanuvchi topa olmaydi', async () => {
    const code = (await env.pg.query<{ tracking_code: string }>(`select tracking_code from public.complaints where id = $1`, [confidentialId])).rows[0].tracking_code
    expect(await B.rpc('find_my_complaint', { p_code: code })).toBeNull()
    expect(await A.rpc('find_my_complaint', { p_code: code.toLowerCase() })).toBe(confidentialId)
  })

  it('"qabul qilindi" bildirishnomasi ikkala rejimda ham egasiga yetadi', async () => {
    const n = await A.select('notifications', { filters: [['notification_type', 'eq', 'complaint']] })
    expect(n.length).toBe(2)
    expect(await B.select('notifications', { filters: [['notification_type', 'eq', 'complaint']] })).toHaveLength(0)
  })

  it('24 soatlik limitdan oshganda rad etiladi', async () => {
    for (let i = 0; i < 3; i++) await submit(B, 'unnamed')
    await submit(B, 'confidential')
    await submit(B, 'confidential')
    await expectError(submit(B, 'unnamed'), 'RATE_LIMITED')
  })

  it('tizimga kirmagan foydalanuvchi murojaat yubora olmaydi', async () => {
    await expectError(anon.rpc('submit_complaint', { p_payload: {} }), 'AUTH_REQUIRED')
  })

  it('MFA (aal2) siz xodim hech narsa ko‘rmaydi', async () => {
    const noMfa = new Agent(env.app)
    await noMfa.call('POST', '/api/auth/login', { email: 'admin@example.com', password: STRONG })
    expect(await noMfa.select('complaints')).toHaveLength(0)
    await expectError(noMfa.rpc('admin_dashboard_stats'), 'FORBIDDEN')
  })

  it('MFA kodi: noto‘g‘ri kod rad etiladi, bir kod ikki marta ishlamaydi', async () => {
    const a = new Agent(env.app)
    await a.call('POST', '/api/auth/login', { email: 'admin@example.com', password: STRONG })
    const { factors } = await a.call('GET', '/api/auth/session')
    const f = factors.find((x: { status: string }) => x.status === 'verified')
    await expectError(a.call('POST', '/api/auth/mfa/verify', { factor_id: f.id, code: '000000' }), 'INVALID_MFA_CODE')
    // Ro‘yxatdan o‘tishda ishlatilgan joriy qadam kodi qayta qabul qilinmaydi
    const sameStep = hotp(base32Decode(admin.secret), totpStep(clock.now))
    await expectError(a.call('POST', '/api/auth/mfa/verify', { factor_id: f.id, code: sameStep }), 'INVALID_MFA_CODE')
    const next = hotp(base32Decode(admin.secret), totpStep(clock.now) + 1)
    await a.call('POST', '/api/auth/mfa/verify', { factor_id: f.id, code: next })
    expect((await a.call('GET', '/api/auth/session')).aal).toBe('aal2')
  })

  it('administrator barchasini, tekshiruvchi faqat biriktirilganini ko‘radi', async () => {
    const all = await admin.select('complaints')
    expect(all.length).toBe(7)
    expect(await reviewer.select('complaints')).toHaveLength(0)
    await admin.rpc('admin_assign_reviewer', { p_id: confidentialId, p_reviewer: reviewer.userId })
    const assigned = await reviewer.select<{ id: string }>('complaints')
    expect(assigned.map((r) => r.id)).toEqual([confidentialId])
  })

  it('embed: kategoriya ma’lumoti ruxsat doirasida qo‘shiladi', async () => {
    const rows = await reviewer.select<{ complaint_categories: { code: string }; faculties: { name: string }; directions: { name: string } }>('complaints', {
      select: '*, complaint_categories(code,title), faculties(name), directions(name)',
    })
    expect(rows[0].complaint_categories.code).toBe('paid_work_preparing')
    expect(rows[0].faculties.name).toBe('Test fakulteti')
    expect(rows[0].directions.name).toBe('Axborot tizimlari')
    await expectError(reviewer.select('complaints', { select: 'id, complaint_identity_links(*)' }), 'INVALID_SELECT')
  })

  it('koordinator murojaatlarni ko‘rmaydi', async () => {
    expect(await coordinator.select('complaints')).toHaveLength(0)
    await expectError(coordinator.rpc('admin_change_status', { p_id: confidentialId, p_status: 'preliminary_review' }), 'FORBIDDEN')
  })

  it('status o‘zgarishi tarixga yoziladi, egasiga bildirishnoma boradi, kim o‘zgartirgani ko‘rinmaydi', async () => {
    await reviewer.rpc('admin_change_status', { p_id: confidentialId, p_status: 'preliminary_review', p_comment: null })
    await expectError(reviewer.rpc('admin_change_status', { p_id: confidentialId, p_status: 'info_requested', p_comment: '' }), 'COMMENT_REQUIRED')
    await reviewer.rpc('admin_change_status', { p_id: confidentialId, p_status: 'info_requested', p_comment: 'Holat qaysi sanada kuzatilganini aniqlashtiring.' })
    const detail = await A.rpc<{ history: Array<Record<string, unknown>>; messages: unknown[] }>('get_my_complaint', { p_id: confidentialId })
    expect(detail.history.map((h) => h.status)).toEqual(['received', 'preliminary_review', 'info_requested'])
    expect(detail.history[0]).not.toHaveProperty('changed_by')
    expect(detail.messages).toHaveLength(1)
    const notes = await A.select<{ title: string }>('notifications', { order: [{ column: 'created_at' }] })
    expect(notes.some((n) => n.title.includes('Qo‘shimcha ma’lumot'))).toBe(true)
  })

  it('murojaatchi xabarida sender_id saqlanmaydi', async () => {
    await A.rpc('post_complaint_message', { p_complaint_id: confidentialId, p_message: 'Holat 3-dekabr kuni kuzatildi.' })
    const msgs = await reviewer.select<{ sender_type: string; sender_id: string | null }>('complaint_messages', {
      filters: [['complaint_id', 'eq', confidentialId]], order: [{ column: 'created_at' }],
    })
    expect(msgs.find((m) => m.sender_type === 'reporter')?.sender_id).toBeNull()
    await expectError(B.rpc('post_complaint_message', { p_complaint_id: confidentialId, p_message: 'salom' }), 'NOT_FOUND')
  })

  it('ichki izohlar: tekshiruvchi qo‘sha oladi, muallif majburan o‘zi bo‘ladi; talaba qo‘sha olmaydi', async () => {
    await reviewer.db({ table: 'complaint_notes', action: 'insert', values: { complaint_id: confidentialId, note: 'Guvohlar bilan suhbat rejalashtirildi.', author_id: admin.userId } })
    const notes = await reviewer.select<{ author_id: string }>('complaint_notes', { filters: [['complaint_id', 'eq', confidentialId]] })
    expect(notes[0].author_id).toBe(reviewer.userId)
    await expectError(A.db({ table: 'complaint_notes', action: 'insert', values: { complaint_id: confidentialId, note: 'x' } }), 'FORBIDDEN')
  })

  it('noto‘g‘ri status o‘tishi va to‘g‘ridan-to‘g‘ri "tasdiqlandi" rad etiladi', async () => {
    await expectError(reviewer.rpc('admin_change_status', { p_id: confidentialId, p_status: 'confirmed', p_comment: 'x' }), 'USE_DECISION_FORM')
    await expectError(reviewer.rpc('admin_change_status', { p_id: confidentialId, p_status: 'received', p_comment: 'x' }), 'INVALID_TRANSITION')
  })

  it('yakuniy qaror faqat dalillar tekshirilgan va tushuntirish holati qayd etilgandan keyin', async () => {
    const decide = (who: Agent, evidence: boolean, explanation: boolean) =>
      who.rpc('admin_decide', {
        p_id: confidentialId, p_decision: 'confirmed', p_summary: 'Dalillar asosida holat tasdiqlandi.',
        p_regulation_ref: 'Ichki tartib 4.2', p_evidence_reviewed: evidence, p_explanation_obtained: explanation, p_explanation_note: null,
      })
    await reviewer.rpc('admin_change_status', { p_id: confidentialId, p_status: 'under_investigation', p_comment: null })
    await expectError(decide(admin, true, true), 'NOT_READY_FOR_DECISION')
    await reviewer.rpc('admin_change_status', { p_id: confidentialId, p_status: 'reviewed', p_comment: null })
    await expectError(decide(reviewer, true, true), 'FORBIDDEN')
    await expectError(decide(admin, false, true), 'EVIDENCE_REVIEW_REQUIRED')
    await expectError(decide(admin, true, false), 'EXPLANATION_NOTE_REQUIRED')
    await decide(admin, true, true)
    const s = await admin.select<{ status: string; decision: string }>('complaints', { select: 'status,decision', filters: [['id', 'eq', confidentialId]] })
    expect(s[0]).toEqual({ status: 'confirmed', decision: 'confirmed' })
  })

  it('shaxsni faqat Privacy Officer, faqat "maxfiy" rejimda, asos bilan ko‘radi va bu qayd etiladi', async () => {
    const reason = 'Murojaatchini bosimdan himoya qilish uchun zarur'
    await expectError(admin.rpc('admin_reveal_identity', { p_id: confidentialId, p_reason: reason }), 'FORBIDDEN')
    await expectError(privacy.rpc('admin_reveal_identity', { p_id: confidentialId, p_reason: 'qisqa' }), 'REASON_REQUIRED')
    const r = await privacy.rpc<{ first_name: string; email: string }>('admin_reveal_identity', { p_id: confidentialId, p_reason: reason })
    expect(r).toMatchObject({ first_name: 'Alisher', email: 'alisher@example.com' })
    await expectError(privacy.rpc('admin_reveal_identity', { p_id: unnamedId, p_reason: reason }), 'IDENTITY_PROTECTED')
    const detail = await A.rpc<{ identity_access_count: number }>('get_my_complaint', { p_id: confidentialId })
    expect(Number(detail.identity_access_count)).toBe(1)
  })

  it('murojaat yuborish auditida yuboruvchi yozilmaydi; audit jurnali o‘zgarmas', async () => {
    const rows = await env.pg.query<{ actor_id: string | null }>(`select actor_id from public.audit_logs where action = 'complaint.submitted'`)
    expect(rows.rows.length).toBeGreaterThan(0)
    expect(rows.rows.every((r) => r.actor_id === null)).toBe(true)
    await expectError(env.pg.query(`update public.audit_logs set reason = 'x'`), 'append-only')
    await expectError(env.pg.query(`delete from public.audit_logs`), 'append-only')
  })

  it('hisob o‘chirilganda murojaat bog‘lanishi uziladi, murojaat qoladi', async () => {
    const temp = await registerAgent(env.app, 'temp@example.com')
    const c = await submit(temp, 'unnamed')
    await expectError(temp.call('POST', '/api/account/delete', {}), 'CONFIRMATION_REQUIRED')
    await temp.call('POST', '/api/account/delete', { confirm: 'DELETE' })
    expect((await env.pg.query(`select 1 from public.complaints where id = $1`, [c.id])).rows).toHaveLength(1)
    expect((await env.pg.query(`select 1 from public.complaint_identity_links where complaint_id = $1`, [c.id])).rows).toHaveLength(0)
    expect((await env.pg.query(`select 1 from auth.users where email = 'temp@example.com'`)).rows).toHaveLength(0)
  })
})

describe('Dalil fayllari', () => {
  let complaintId: string
  const png = () => {
    const b = new Uint8Array(5 * 1024 * 1024 + 10)
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    return b
  }

  it('egasi bo‘laklab yuklaydi; imzo mos kelmasa rad etiladi', async () => {
    const t = await registerAgent(env.app, 'evidence@example.com')
    complaintId = (await submit(t, 'confidential')).id
    const file = png()
    const q = (part: number, extra = '') => `/api/evidence/upload?complaint_id=${complaintId}&file_type=image/png&file_size=${file.length}&part=${part}&parts=2${extra}`
    const fake = new Uint8Array(4 * 1024 * 1024)
    await expectError(t.call('POST', q(0), fake), 'FILE_SIGNATURE_MISMATCH')
    await expectError(B.call('POST', q(0), file.subarray(0, 4 * 1024 * 1024)), 'NOT_FOUND')
    const first = await t.call('POST', q(0), file.subarray(0, 4 * 1024 * 1024))
    // Yuklash tugamaguncha xodim ham, egasi ham ko‘rmaydi
    expect((await t.rpc('get_my_complaint', { p_id: complaintId })).attachments).toHaveLength(0)
    const done = await t.call('POST', q(1, `&attachment_id=${first.attachment_id}`), file.subarray(4 * 1024 * 1024))
    expect(done.attachment).toMatchObject({ file_type: 'image/png', scan_status: 'pending', file_name: 'dalil-1.png' })
    expect((await t.rpc('get_my_complaint', { p_id: complaintId })).attachments).toHaveLength(1)

    // Ko‘rish: begona — yo‘q, administrator — ha (audit bilan)
    const id = done.attachment.id
    expect((await B.raw('GET', `/api/evidence/view?id=${id}&part=0`)).status).toBe(404)
    const res = await admin.raw('GET', `/api/evidence/view?id=${id}&part=0`)
    expect(res.status).toBe(200)
    expect(res.headers.get('x-parts')).toBe('2')
    const audit = await env.pg.query<{ actor_id: string }>(`select actor_id from public.audit_logs where action = 'evidence.viewed'`)
    expect(audit.rows[0].actor_id).toBe(admin.userId)
    // Koordinatorda dalil ko‘rish huquqi yo‘q
    expect((await coordinator.raw('GET', `/api/evidence/view?id=${id}&part=0`)).status).toBe(404)
  })
})

describe('So‘rovnomalar', () => {
  let surveyId: string
  let answers: unknown[]

  beforeAll(async () => {
    surveyId = (await env.pg.query<{ id: string }>(`select id from public.surveys where title = 'Ko‘chirmachilikka qarshi eng samarali yechim'`)).rows[0].id
    const opts = await env.pg.query<{ qid: string; oid: string }>(
      `select q.id as qid, o.id as oid from public.survey_questions q join public.survey_options o on o.question_id = q.id
       where q.survey_id = $1 order by o.display_order limit 2`, [surveyId],
    )
    answers = [{ question_id: opts.rows[0].qid, option_ids: opts.rows.map((o) => o.oid) }]
  })

  it('ochiq so‘rovnomada natija ovoz berishdan oldin ko‘rinmaydi', async () => {
    await expectError(A.rpc('get_survey_results', { p_survey_id: surveyId }), 'RESULTS_LOCKED')
  })

  it('bir foydalanuvchi faqat bir marta ovoz beradi', async () => {
    await A.rpc('submit_survey', { p_survey_id: surveyId, p_answers: answers })
    await expectError(A.rpc('submit_survey', { p_survey_id: surveyId, p_answers: answers }), 'ALREADY_VOTED')
    expect(await A.rpc('my_survey_participation')).toEqual([surveyId])
  })

  it('javoblar profildan ajratilgan; ishtirok vaqti kun aniqligida', async () => {
    const p = await env.pg.query<{ completed_at: string }>(`select completed_at from public.survey_participation`)
    expect(p.rows[0].completed_at).toMatch(/T00:00:00(\.0+)?\+00:00$/)
  })

  it('kichik namunada natijalar talabaga yashiriladi, xodimga ogohlantirish bilan ko‘rinadi', async () => {
    const r = await A.rpc<{ suppressed: boolean; total: number | null }>('get_survey_results', { p_survey_id: surveyId })
    expect(r.suppressed).toBe(true)
    expect(r.total).toBeNull()
    const s = await coordinator.rpc('get_survey_results', { p_survey_id: surveyId })
    expect(s).toMatchObject({ suppressed: false, small_sample: true, total: 1 })
  })

  it('yetarli ishtirokchi bo‘lsa natijalar ko‘rsatiladi', async () => {
    for (let i = 0; i < 5; i++) {
      const u = await registerAgent(env.app, `voter${i}@example.com`)
      await u.rpc('submit_survey', { p_survey_id: surveyId, p_answers: answers })
    }
    const r = await A.rpc<{ suppressed: boolean; total: number; questions: Array<{ options: Array<{ count: number }> }> }>('get_survey_results', { p_survey_id: surveyId })
    expect(r.suppressed).toBe(false)
    expect(r.total).toBe(6)
    expect(Number(r.questions[0].options[0].count)).toBe(6)
  })

  it('koordinator so‘rovnoma yarata oladi, talaba yarata olmaydi', async () => {
    await coordinator.db({ table: 'surveys', action: 'insert', values: { title: 'Yangi so‘rovnoma', status: 'draft' } })
    await expectError(A.db({ table: 'surveys', action: 'insert', values: { title: 'Talaba so‘rovnomasi', status: 'draft' } }), 'FORBIDDEN')
    const drafts = await A.select('surveys', { filters: [['status', 'eq', 'draft']] })
    expect(drafts).toHaveLength(0)
  })

  it('savollar variantlari bilan birga o‘qiladi (embed)', async () => {
    const qs = await A.select<{ survey_options: unknown[] }>('survey_questions', { select: '*, survey_options(*)', filters: [['survey_id', 'eq', surveyId]] })
    expect(qs.length).toBeGreaterThan(0)
    expect(qs[0].survey_options.length).toBeGreaterThan(1)
  })
})

describe('Viktorina va sertifikat', () => {
  it('to‘g‘ri javoblar talabaga ko‘rinmaydi, ball serverda hisoblanadi', async () => {
    expect(await A.select('quiz_questions').catch(() => [])).toHaveLength(0)
    const quiz = (await env.pg.query<{ id: string }>(`select id from public.quizzes limit 1`)).rows[0].id
    const q = await A.rpc<{ questions: Array<Record<string, unknown>> }>('get_quiz', { p_quiz_id: quiz })
    expect(q.questions).toHaveLength(12)
    expect(q.questions[0]).not.toHaveProperty('correct_answer')
    const correct = await env.pg.query<{ id: string; correct_answer: number }>(`select id, correct_answer from public.quiz_questions where quiz_id = $1`, [quiz])
    const res = await A.rpc<{ score: number; passed: boolean; certificate_code: string; level: string }>('submit_quiz', {
      p_quiz_id: quiz, p_answers: Object.fromEntries(correct.rows.map((r) => [r.id, r.correct_answer])),
    })
    expect(res).toMatchObject({ score: 100, passed: true, level: 'expert' })
    expect(res.certificate_code).toMatch(/^HTC-[A-Z0-9]{10}$/)
    const v = await anon.rpc<{ valid: boolean; holder: string }>('verify_certificate', { p_code: res.certificate_code })
    expect(v.valid).toBe(true)
    expect(v.holder).toMatch(/^Alisher /)
  })
})

describe('Ommaviy kirish va administrator funksiyalari', () => {
  it('mehmon umumiy statistikani oladi, shaxsiy ma’lumotni emas', async () => {
    const s = await anon.rpc<Record<string, number>>('get_public_stats')
    expect(Number(s.complaints_total)).toBeGreaterThan(0)
    expect(await anon.select('faculties')).not.toHaveLength(0)
    await expectError(anon.select('profiles'), 'AUTH_REQUIRED')
    await expectError(anon.rpc('my_access'), 'AUTH_REQUIRED')
  })

  it('kichik toifalar ommaviy statistikada yashiriladi', async () => {
    const s = await anon.rpc<{ categories: Array<{ code: string; received: number | null }> }>('get_public_statistics')
    expect(s.categories.find((c) => c.code === 'paid_work_preparing')?.received).toBeGreaterThanOrEqual(5)
    expect(s.categories.find((c) => c.code === 'other')?.received).toBeNull()
  })

  it('foydalanuvchilar ro‘yxatini ko‘rish audit qilinadi', async () => {
    await admin.rpc('admin_list_users', { p_search: 'ali', p_limit: 10, p_offset: 0 })
    expect((await env.pg.query(`select 1 from public.audit_logs where action = 'profiles.listed'`)).rows.length).toBe(1)
    await expectError(coordinator.rpc('admin_list_users', {}), 'FORBIDDEN')
  })

  it('birinchi super admin BOOTSTRAP_ADMIN_EMAIL orqali, ikkinchisi — yo‘q; oxirgisini olib bo‘lmaydi', async () => {
    const root = await staffAgent(env, 'root@example.com', [])
    expect((await root.rpc<{ roles: string[] }>('my_access')).roles).toContain('super_admin')
    const late = await registerAgent(env.app, 'root2@example.com')
    expect((await late.rpc<{ roles: string[] }>('my_access')).roles).toEqual(['student'])
    await expectError(root.rpc('admin_set_user_role', { p_user_id: root.userId, p_role: 'super_admin', p_grant: false }), 'LAST_SUPER_ADMIN')
  })

  it('parol tiklash havolasi: faqat ruxsatli xodim, bir martalik, yangi sessiya beradi', async () => {
    await expectError(coordinator.call('POST', '/api/admin/reset-link', { user_id: studentAId }), 'FORBIDDEN')
    // university_admin xodim hisobini tiklay olmaydi (faqat super_admin)
    await expectError(admin.call('POST', '/api/admin/reset-link', { user_id: reviewer.userId }), 'FORBIDDEN')
    const { url } = await admin.call<{ url: string }>('POST', '/api/admin/reset-link', { user_id: studentAId })
    const token = url.split('#token=')[1]
    const guest = new Agent(env.app)
    await expectError(guest.call('POST', '/api/auth/reset', { token, password: 'qisqa' }), 'WEAK_PASSWORD')
    await guest.call('POST', '/api/auth/reset', { token, password: 'Yangi-Parol-2026' })
    expect((await guest.call('GET', '/api/auth/session')).user.email).toBe('alisher@example.com')
    await expectError(new Agent(env.app).call('POST', '/api/auth/reset', { token, password: 'Yana-Parol-2026' }), 'RESET_LINK_INVALID')
    // Eski sessiyalar bekor qilinadi
    expect((await A.call('GET', '/api/auth/session')).user).toBeNull()
    await A.call('POST', '/api/auth/login', { email: 'alisher@example.com', password: 'Yangi-Parol-2026' })
  })

  it('media yuklash: faqat ruxsatli xodim, imzo tekshiriladi, ommaviy URL orqali beriladi', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8])
    await expectError(A.call('POST', '/api/media/upload?bucket=media&type=image/png', png), 'FORBIDDEN')
    await expectError(coordinator.call('POST', '/api/media/upload?bucket=media&type=image/png', new Uint8Array([1, 2, 3, 4])), 'FILE_SIGNATURE_MISMATCH')
    const { url } = await coordinator.call<{ url: string }>('POST', '/api/media/upload?bucket=media&type=image/png', png)
    const res = await anon.raw('GET', url)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect((await anon.raw('GET', '/media/media/../../etc/passwd')).status).toBe(404)
  })

  it('HALOL AI: kalit bo‘lmasa FAQ rejimida javob beradi, mehmonga yopiq', async () => {
    await expectError(anon.call('POST', '/api/ai', { messages: [{ role: 'user', content: 'plagiat nima' }] }), 'AUTH_REQUIRED')
    const r = await A.call<{ mode: string; matches: unknown[] }>('POST', '/api/ai', { messages: [{ role: 'user', content: 'Murojaatim maxfiy qoladimi?' }] })
    expect(r.mode).toBe('faq')
  })
})
