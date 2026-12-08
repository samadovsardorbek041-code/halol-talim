import { describe, expect, it } from 'vitest'
import { normalizePhone, passwordMeetsPolicy, passwordScore, PHONE_RE, TRACKING_RE } from '@/lib/validation'
import { detectType, validateEvidence } from '@/lib/files'
import { slugify } from '@/lib/utils'
import { extractCode } from '@/lib/api'

describe('parol', () => {
  it('kuchsiz parollarni rad etadi', () => {
    expect(passwordMeetsPolicy('qwerty')).toBe(false)
    expect(passwordMeetsPolicy('qwertyuiop')).toBe(false)
    expect(passwordMeetsPolicy('aaaaaaaaaaaa')).toBe(false)
    expect(passwordScore('password')).toBe(0)
  })
  it('talablarga javob beruvchi parolni qabul qiladi', () => {
    expect(passwordMeetsPolicy('Halollik2026')).toBe(true)
    expect(passwordScore('Halollik-2026!Qarshi')).toBe(4)
  })
})

describe('telefon', () => {
  it('turli formatlarni +998XXXXXXXXX ga keltiradi', () => {
    expect(normalizePhone('+998 90 123-45-67')).toBe('+998901234567')
    expect(normalizePhone('901234567')).toBe('+998901234567')
    expect(PHONE_RE.test(normalizePhone('998901234567'))).toBe(true)
    expect(PHONE_RE.test(normalizePhone('12345'))).toBe(false)
  })
})

describe('murojaat raqami', () => {
  it('HT-YYYY-XXXXXX formatini tekshiradi', () => {
    expect(TRACKING_RE.test('HT-2026-A7K9X2')).toBe(true)
    expect(TRACKING_RE.test('HT-26-A7K9X2')).toBe(false)
    expect(TRACKING_RE.test('ht-2026-a7k9x2')).toBe(false)
  })
})

describe('dalil fayllari', () => {
  const file = (name: string, type: string, size: number) => new File([new Uint8Array(size)], name, { type })
  it('ruxsat etilgan turlarni qabul qiladi', () => {
    expect(validateEvidence(file('a.jpg', 'image/jpeg', 1000))).toBeNull()
    expect(validateEvidence(file('a.mp4', 'video/mp4', 1000))).toBeNull()
  })
  it('noma’lum turlarni va katta fayllarni rad etadi', () => {
    expect(validateEvidence(file('a.exe', 'application/x-msdownload', 100))).toBe('UNSUPPORTED_TYPE')
    expect(validateEvidence(file('a.svg', 'image/svg+xml', 100))).toBe('UNSUPPORTED_TYPE')
    expect(validateEvidence(file('a.png', 'image/png', 11 * 1024 * 1024))).toBe('FILE_TOO_LARGE')
    expect(validateEvidence(file('a.png', 'image/png', 0))).toBe('FILE_TOO_LARGE')
  })
  it('MIME bo‘sh bo‘lsa kengaytma bo‘yicha aniqlaydi', () => {
    expect(detectType(file('dalil.DOCX', '', 10))).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  })
})

describe('yordamchilar', () => {
  it('slugify o‘zbekcha harflarni to‘g‘ri o‘giradi', () => {
    expect(slugify('Ko‘chirmachilik nima?')).toBe('kochirmachilik-nima')
    expect(slugify('  Yangi   so‘rovnoma  ')).toBe('yangi-sorovnoma')
  })
  it('server xato kodlarini ajratadi', () => {
    expect(extractCode('RATE_LIMITED')).toBe('RATE_LIMITED')
    expect(extractCode('ANSWER_REQUIRED:123e4567')).toBe('ANSWER_REQUIRED')
    expect(extractCode('permission denied for table x')).toBe('permission denied for table x')
  })
})
