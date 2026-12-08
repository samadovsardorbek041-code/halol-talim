// =====================================================================
// Jadvallarga kirish siyosatlari (oldingi RLS siyosatlarining aynan nusxasi).
// Ifodalar SQL’da, joriy foydalanuvchi ma’lumoti bilan bajariladi:
//   auth.uid(), private.has_permission('...'), private.my_user_ref() va h.k.
// Ro‘yxatda yo‘q jadval (complaint_identity_links, survey_responses, survey_answers,
// auth.*) API orqali umuman ochilmaydi.
// =====================================================================

export type Policy = {
  /** O‘qish sharti (SQL). Yo‘q bo‘lsa — o‘qib bo‘lmaydi. */
  read?: string
  /** Mehmonlar (tizimga kirmagan) ham o‘qiy oladimi */
  anon?: boolean
  insert?: { check: string; columns?: string[]; force?: Record<string, 'auth.uid()'> }
  update?: { using: string; check?: string; columns?: string[] }
  delete?: { using: string }
}

const can = (perm: string) => `private.has_permission('${perm}')`

const managed = (perm: string, read: string, anon = true): Policy => ({
  read: `(${read}) or ${can(perm)}`,
  anon,
  insert: { check: can(perm) },
  update: { using: can(perm) },
  delete: { using: can(perm) },
})

const reference = managed('reference.manage', 'is_active')

const surveyVisible = (surveyCol: string) =>
  `exists (select 1 from public.surveys s where s.id = ${surveyCol} and (s.status in ('active', 'paused', 'closed') or ${can('surveys.manage')}))`

const ownNotification = `user_id = auth.uid() or user_ref = private.my_user_ref()`

export const POLICIES: Record<string, Policy> = {
  universities: reference,
  faculties: reference,
  directions: reference,
  education_forms: reference,
  academic_groups: reference,
  complaint_categories: reference,

  profiles: {
    read: 'auth_user_id = auth.uid()',
    update: {
      using: 'auth_user_id = auth.uid()',
      columns: ['first_name', 'last_name', 'patronymic', 'phone', 'faculty_id', 'direction_id', 'course', 'group_id', 'education_type_id', 'locale'],
    },
  },

  roles: { read: 'true' },
  permissions: { read: 'true' },
  role_permissions: {
    read: 'true',
    insert: { check: can('roles.manage') },
    delete: { using: can('roles.manage') },
  },
  user_roles: { read: `user_id = auth.uid() or ${can('roles.manage')}` },

  complaints: {
    read: `${can('complaints.view_all')} or (assigned_reviewer_id = auth.uid() and ${can('complaints.view_assigned')})`,
  },
  complaint_attachments: { read: `scan_status <> 'uploading' and private.staff_can_view_complaint(complaint_id)` },
  complaint_status_history: { read: 'private.staff_can_view_complaint(complaint_id)' },
  complaint_messages: { read: 'private.staff_can_view_complaint(complaint_id)' },
  complaint_notes: {
    read: `${can('complaints.notes')} and private.staff_can_view_complaint(complaint_id)`,
    insert: {
      check: `author_id = auth.uid() and ${can('complaints.notes')} and private.staff_can_view_complaint(complaint_id)`,
      columns: ['complaint_id', 'note'],
      force: { author_id: 'auth.uid()' },
    },
  },

  surveys: managed('surveys.manage', `status in ('active', 'paused', 'closed')`),
  survey_questions: { ...managed('surveys.manage', surveyVisible('survey_id'), false), read: surveyVisible('survey_id') },
  survey_options: {
    ...managed('surveys.manage', 'false', false),
    read: `exists (select 1 from public.survey_questions q where q.id = question_id and ${surveyVisible('q.survey_id')})`,
  },
  survey_participation: { read: 'user_id = auth.uid()' },

  quizzes: managed('quizzes.manage', `status = 'published'`),
  // To‘g‘ri javoblar talabaga ochilmaydi — viktorina get_quiz() orqali beriladi
  quiz_questions: managed('quizzes.manage', 'false', false),
  quiz_results: { read: 'user_id = auth.uid()' },

  notifications: {
    read: ownNotification,
    update: { using: ownNotification, columns: ['is_read'] },
    delete: { using: ownNotification },
  },

  news: managed('news.manage', `status = 'published' and published_at <= now()`),
  articles: managed('articles.manage', `status = 'published'`),
  static_pages: managed('pages.manage', 'true'),
  faqs: managed('pages.manage', 'is_active'),

  audit_logs: { read: can('audit.view') },

  platform_settings: {
    read: `is_public or ${can('settings.manage')}`,
    anon: true,
    insert: { check: can('settings.manage') },
    update: { using: can('settings.manage') },
  },
}

/** Ichma-ich (embed) o‘qish uchun ruxsat etilgan bog‘lanishlar */
export const RELATIONS: Record<string, Record<string, { kind: 'one' | 'many'; local: string; foreign: string; order?: string }>> = {
  complaints: {
    complaint_categories: { kind: 'one', local: 'category_id', foreign: 'id' },
    faculties: { kind: 'one', local: 'faculty_id', foreign: 'id' },
    directions: { kind: 'one', local: 'direction_id', foreign: 'id' },
  },
  survey_questions: { survey_options: { kind: 'many', local: 'id', foreign: 'question_id', order: 'display_order' } },
}

/** Yozishda hech qachon mijozdan qabul qilinmaydigan ustunlar */
export const PROTECTED_COLUMNS = new Set(['id', 'created_at', 'updated_at'])
