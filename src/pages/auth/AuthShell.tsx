import type { ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { AnimatedGradient } from '@/components/motion/backgrounds'
import { BrandMark, PartnerLogos } from '@/components/layout/Brand'

export function AuthShell({ title, subtitle, children, wide }: { title: string; subtitle?: string; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n()
  return (
    <div className="container py-10 md:py-16">
      <div className={`mx-auto grid overflow-hidden rounded-2xl border bg-surface shadow-lift ${wide ? 'max-w-5xl lg:grid-cols-[0.8fr_1.2fr]' : 'max-w-4xl md:grid-cols-[0.9fr_1.1fr]'}`}>
        <aside className="relative hidden overflow-hidden bg-navy p-10 text-white md:flex md:flex-col">
          <AnimatedGradient />
          <div className="relative flex items-center gap-3"><BrandMark className="size-11" /><span className="text-lg font-bold">HALOL TA’LIM</span></div>
          <p className="relative mt-auto text-2xl font-semibold leading-snug text-white">{t.home.title1}<br />{t.home.title2}</p>
          <div className="relative mt-8 flex items-center gap-4 border-t border-white/10 pt-6">
            <PartnerLogos size="lg" className="shrink-0" />
            <p className="text-xs leading-relaxed text-white/60">{t.common.initiative}</p>
          </div>
          <p className="relative mt-6 flex items-start gap-2 text-sm text-white/65"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />{t.auth.register.noPassport}</p>
        </aside>
        <div className="p-6 sm:p-10">
          <div className="mb-6 flex items-center gap-3 md:hidden">
            <PartnerLogos size="md" />
            <p className="text-xs leading-snug text-muted-foreground">{t.common.initiative}</p>
          </div>
          <h1 className="text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  )
}
