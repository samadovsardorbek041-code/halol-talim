import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import uz, { type Dict } from './uz'

export type Locale = 'uz' | 'ru' | 'en'
export const locales: { code: Locale; label: string; short: string }[] = [
  { code: 'uz', label: 'O‘zbekcha', short: 'UZ' },
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'en', label: 'English', short: 'EN' },
]

const loaders: Record<Locale, () => Promise<Dict>> = {
  uz: async () => uz,
  ru: async () => (await import('./ru')).default,
  en: async () => (await import('./en')).default,
}

const intlLocale: Record<Locale, string> = { uz: 'uz-Latn-UZ', ru: 'ru-RU', en: 'en-GB' }

/** "{n} ta" kabi shablonlarni to‘ldiradi */
export function fmt(template: string, vars: Record<string, string | number> = {}) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`))
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']

function formatUz(date: Date, opts: Intl.DateTimeFormatOptions) {
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = date.getDate()
  const m = date.getMonth()
  let out: string
  if (opts.month === '2-digit' || opts.month === 'numeric') out = `${pad(day)}.${pad(m + 1)}.${date.getFullYear()}`
  else {
    const month = opts.month === 'short' ? UZ_MONTHS[m].slice(0, 3) : UZ_MONTHS[m]
    out = `${day}-${month}${opts.year ? `, ${date.getFullYear()}` : ''}`
  }
  if (opts.hour) out += `, ${pad(date.getHours())}:${pad(date.getMinutes())}${opts.second ? `:${pad(date.getSeconds())}` : ''}`
  return out
}

type Ctx = {
  t: Dict
  locale: Locale
  setLocale: (l: Locale) => void
  f: typeof fmt
  formatDate: (d: string | Date | null | undefined, opts?: Intl.DateTimeFormatOptions) => string
  formatNumber: (n: number | null | undefined) => string
}

const I18nContext = createContext<Ctx | null>(null)

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem('ht-locale')
    if (saved === 'uz' || saved === 'ru' || saved === 'en') return saved
  } catch {
    /* localStorage mavjud emas */
  }
  return 'uz'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)
  const [dict, setDict] = useState<Dict>(uz)

  useEffect(() => {
    let alive = true
    loaders[locale]().then((d) => alive && setDict(d))
    document.documentElement.lang = locale
    try {
      localStorage.setItem('ht-locale', locale)
    } catch {
      /* e’tiborsiz */
    }
    return () => {
      alive = false
    }
  }, [locale])

  const formatDate = useCallback(
    (d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) => {
      if (!d) return '—'
      const date = typeof d === 'string' ? new Date(d) : d
      if (Number.isNaN(date.getTime())) return '—'
      // Ba’zi brauzerlarda o‘zbek tili lokal ma’lumotlari yo‘q — oy nomlari qo‘lda
      if (locale === 'uz') return formatUz(date, opts)
      try {
        return new Intl.DateTimeFormat(intlLocale[locale], opts).format(date)
      } catch {
        return date.toLocaleDateString()
      }
    },
    [locale],
  )

  const formatNumber = useCallback(
    (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat(intlLocale[locale]).format(n)),
    [locale],
  )

  const value = useMemo<Ctx>(
    () => ({ t: dict, locale, setLocale: setLocaleState, f: fmt, formatDate, formatNumber }),
    [dict, locale, formatDate, formatNumber],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}
