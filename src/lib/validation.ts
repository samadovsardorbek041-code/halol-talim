import { z } from 'zod'
import type { Dict } from '@/i18n/uz'
import { fmt } from '@/i18n'

export const PHONE_RE = /^\+998\d{9}$/
export const NAME_RE = /^[\p{L}][\p{L}\s‘’ʻʼ'`-]*$/u
export const TRACKING_RE = /^HT-\d{4}-[A-Z0-9]{6}$/

const COMMON = ['password', 'parol123', '1234567890', 'qwerty1234', 'qwertyuiop', '12345678910', 'admin12345', 'iloveyou12']

/** 0..4 — parol kuchi */
export function passwordScore(pw: string): number {
  if (!pw) return 0
  let score = 0
  if (pw.length >= 10) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  if (pw.length >= 14) score++
  if (COMMON.includes(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) score = 0
  return Math.min(4, Math.max(0, score - (pw.length < 10 ? 1 : 0)))
}

export function passwordMeetsPolicy(pw: string) {
  return pw.length >= 10 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw) && passwordScore(pw) >= 2
}

/** "+998 90 123 45 67" kabi kiritishni +998901234567 ga keltiradi */
export function normalizePhone(input: string) {
  const digits = input.replace(/\D/g, '')
  if (digits.startsWith('998')) return `+${digits.slice(0, 12)}`
  if (digits.length === 9) return `+998${digits}`
  return `+${digits}`
}

export function formatPhone(p: string) {
  const d = p.replace(/\D/g, '')
  if (d.length !== 12) return p
  return `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`
}

export function makeSchemas(t: Dict) {
  const v = t.validation
  const name = z.string().trim().min(1, v.required).max(60, fmt(v.max, { n: 60 })).regex(NAME_RE, v.name)
  const optionalName = z.string().trim().max(60, fmt(v.max, { n: 60 })).refine((s) => s === '' || NAME_RE.test(s), v.name)
  const phone = z.string().trim().transform(normalizePhone).refine((s) => PHONE_RE.test(s), v.phone)
  const email = z.string().trim().toLowerCase().email(v.email).max(254)
  const uuid = z.string().uuid(v.select)

  const personal = z.object({ first_name: name, last_name: name, patronymic: optionalName, phone, email })
  const education = z.object({
    university_id: uuid,
    faculty_id: uuid,
    // Fakultetda yo‘nalishlar hali kiritilmagan bo‘lsa, bo‘sh qolishi mumkin (forma alohida tekshiradi)
    direction_id: z.string().optional(),
    course: z.coerce.number().int().min(1, v.select).max(5),
    group_id: z.string().optional(),
    education_type_id: uuid,
  })
  const security = z
    .object({
      password: z.string().min(10, fmt(v.min, { n: 10 })).refine(passwordMeetsPolicy, v.passwordWeak),
      confirm: z.string(),
      accept_privacy: z.literal(true, { errorMap: () => ({ message: v.accept }) }),
      accept_terms: z.literal(true, { errorMap: () => ({ message: v.accept }) }),
    })
    .refine((d) => d.password === d.confirm, { path: ['confirm'], message: v.passwordMismatch })

  return { name, optionalName, phone, email, uuid, personal, education, security }
}
