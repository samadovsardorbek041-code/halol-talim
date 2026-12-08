import type { Dict } from '@/i18n/uz'
import { AppError, extractCode } from './api'

/** Har qanday xatoni foydalanuvchi tilidagi tushunarli xabarga aylantiradi */
export function errorMessage(t: Dict, e: unknown): string {
  const errors = t.errors as Record<string, string>
  const raw = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  const code = e instanceof AppError ? e.code : extractCode(raw)

  if (code && errors[code]) return errors[code]
  // Server kodlari → umumiy xabarlar
  const alias: Record<string, keyof Dict['errors']> = {
    INVALID_CREDENTIALS: 'invalidCredentials', USER_EXISTS: 'userExists', WEAK_PASSWORD: 'weakPassword',
    LOGIN_LOCKED: 'tooManyRequests', TOO_MANY_ATTEMPTS: 'tooManyRequests', TOO_MANY_REGISTRATIONS: 'tooManyRequests',
    DUPLICATE: 'duplicate', IN_USE: 'inUse', FORBIDDEN: 'forbidden', FORBIDDEN_COLUMN: 'forbidden', FORBIDDEN_ORIGIN: 'forbidden',
    NOT_FOUND: 'notFound', MULTIPLE_ROWS: 'generic',
  }
  if (code && alias[code]) return errors[alias[code] as string]
  const lower = raw.toLowerCase()
  if (lower.includes('invalid login credentials')) return t.errors.invalidCredentials
  if (lower.includes('email not confirmed')) return t.errors.emailNotConfirmed
  if (lower.includes('already registered') || lower.includes('already been registered')) return t.errors.userExists
  if (lower.includes('rate limit') || lower.includes('too many') || lower.includes('429')) return t.errors.tooManyRequests
  if (lower.includes('weak') && lower.includes('password')) return t.errors.weakPassword
  if (lower.includes('jwt') && lower.includes('expired')) return t.errors.sessionExpired
  if (lower.includes('failed to fetch') || lower.includes('network') || code === 'network') return t.errors.network
  if (lower.includes('permission denied') || lower.includes('row-level security') || code === 'FORBIDDEN') return t.errors.forbidden
  if (code === 'NOT_FOUND') return t.errors.notFound
  if (lower.includes('duplicate key')) return t.errors.duplicate
  if (lower.includes('violates foreign key')) return t.errors.inUse
  return t.errors.generic
}
