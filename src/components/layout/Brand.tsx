import { Link } from 'react-router-dom'
import { usePublicSettings } from '@/hooks/useData'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id="bm-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2563EB" /><stop offset="1" stopColor="#10B981" /></linearGradient>
      </defs>
      <path d="M32 4 9 12v17c0 15.5 9.8 26.6 23 31 13.2-4.4 23-15.5 23-31V12L32 4Z" fill="#071426" />
      <path d="M32 8.6 13 15.2V29c0 13.2 8.1 22.6 19 26.6 10.9-4 19-13.4 19-26.6V15.2L32 8.6Z" fill="none" stroke="#D4AF37" strokeWidth="2" />
      <path d="M20 25c4-1.6 8-1.4 12 1v17c-4-2.4-8-2.6-12-1V25Zm24 0c-4-1.6-8-1.4-12 1v17c4-2.4 8-2.6 12-1V25Z" fill="url(#bm-g)" />
    </svg>
  )
}

/** Asl logotip fayllari (public/brand). Admin sozlamalarda boshqa asl fayl yuklasa, o‘sha ko‘rsatiladi. */
export const DEFAULT_LOGOS = { youth: '/brand/yoshlar-ittifoqi.png', uni: '/brand/qardtu.png' }

export function useBrandLogos() {
  const { data } = usePublicSettings()
  const pick = (v: unknown, fallback: string | null) => (typeof v === 'string' && v ? v : fallback)
  return {
    platform: pick(data?.logo_platform_url, null),
    youth: pick(data?.logo_youth_union_url, DEFAULT_LOGOS.youth) as string,
    uni: pick(data?.logo_university_url, DEFAULT_LOGOS.uni) as string,
  }
}

export const YOUTH_ALT = 'O‘zbekiston yoshlar ittifoqi'
export const UNI_ALT = 'Qarshi davlat texnika universiteti'

/** Ikki tashkilot logotipi: asl fayllar o‘zgartirilmaydi, faqat konteynerda ko‘rsatiladi */
export function PartnerLogos({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const { youth, uni } = useBrandLogos()
  const box = size === 'sm' ? 'size-7' : size === 'lg' ? 'size-16' : 'size-11'
  return (
    <span className={cn('flex shrink-0 items-center gap-2', className)}>
      <img src={youth} alt={YOUTH_ALT} className={cn(box, 'shrink-0 rounded-[22%] object-cover shadow-sm ring-1 ring-white/10')} />
      <img src={uni} alt={UNI_ALT} className={cn(box, 'shrink-0 rounded-full bg-white object-cover shadow-sm ring-1 ring-black/5')} />
    </span>
  )
}

/** Platforma, Yoshlar ittifoqi va universitet logotiplari. */
export function Logos({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  const { platform } = useBrandLogos()
  return (
    <div className="flex shrink-0 items-center gap-3">
      <Link to="/" className="flex items-center gap-2.5 rounded-md focus-visible:ring-2" aria-label={t.common.appName}>
        {platform ? <img src={platform} alt="" className="h-9 w-auto object-contain" /> : <BrandMark />}
        <span className="whitespace-nowrap text-[0.95rem] font-bold tracking-tight">HALOL TA’LIM</span>
      </Link>
      {!compact && <PartnerLogos size="sm" className="hidden border-l pl-3 sm:flex" />}
    </div>
  )
}
