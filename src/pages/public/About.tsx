import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { useI18n } from '@/i18n'
import { Reveal, Stagger, StaggerItem } from '@/components/motion'
import { Button } from '@/components/ui/button'
import { BrandMark, PartnerLogos } from '@/components/layout/Brand'

export default function About() {
  const { t } = useI18n()
  const a = t.about
  return (
    <div className="container py-14">
      <Reveal className="max-w-3xl">
        <h1 className="text-4xl md:text-5xl">{a.title}</h1>
        <p className="mt-5 text-xl leading-relaxed text-muted-foreground">{a.lead}</p>
      </Reveal>

      <div className="mt-16 grid gap-12 lg:grid-cols-2">
        <Reveal>
          <h2 className="text-2xl">{a.whyTitle}</h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">{a.why}</p>
        </Reveal>
        <Reveal delay={0.1}>
          <h2 className="text-2xl">{a.goalsTitle}</h2>
          <ul className="mt-4 grid gap-3">
            {a.goals.map((g) => (
              <li key={g} className="flex gap-3"><Check className="mt-1 size-4 shrink-0 text-emerald" aria-hidden /><span>{g}</span></li>
            ))}
          </ul>
        </Reveal>
      </div>

      <h2 className="mt-20 text-2xl">{a.principlesTitle}</h2>
      <Stagger className="mt-6 grid gap-4 md:grid-cols-3">
        {a.principles.map((p) => (
          <StaggerItem key={p.title} className="rounded-xl border bg-surface p-6 shadow-soft">
            <h3 className="text-lg font-semibold">{p.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.text}</p>
          </StaggerItem>
        ))}
      </Stagger>

      <Reveal className="mt-20 flex flex-col gap-6 rounded-2xl border bg-surface p-8 md:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <BrandMark className="size-14" />
          <PartnerLogos size="lg" />
        </div>
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">{a.initiativeTitle}</p>
          <p className="mt-1 text-lg font-medium">{t.common.initiative}</p>
        </div>
        <Button asChild><Link to="/murojaat">{t.home.ctaReport}</Link></Button>
      </Reveal>
    </div>
  )
}
