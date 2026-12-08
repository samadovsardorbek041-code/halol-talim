import { lazy, Suspense, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, BookOpen, Bot, CircleCheck, EyeOff, GraduationCap, LineChart, LockKeyhole, MessagesSquare, ShieldCheck } from 'lucide-react'
import { motion } from 'framer-motion'
import { useI18n } from '@/i18n'
import { usePublicStats } from '@/hooks/useData'
import { apiEnabled, db } from '@/lib/api'
import { isLowPowerDevice, prefersReducedMotion } from '@/lib/utils'
import type { NewsItem } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/misc'
import { AnimatedCounter, Magnetic, Reveal, Stagger, StaggerItem } from '@/components/motion'
import { AnimatedGradient, NetworkParticles } from '@/components/motion/backgrounds'
import { TextReveal } from '@/components/motion/TextReveal'
import { HeroFallback } from '@/components/hero/HeroFallback'

const HeroScene = lazy(() => import('@/components/hero/HeroScene'))

function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

function Hero() {
  const { t, formatNumber } = useI18n()
  const { data: stats } = usePublicStats()
  const use3d = useMemo(() => !prefersReducedMotion() && !isLowPowerDevice() && webglAvailable(), [])
  const s = t.home.stats
  const counters = [
    { label: s.students, value: stats?.students },
    { label: s.complaints, value: stats?.complaints_total },
    { label: s.reviewed, value: stats?.complaints_reviewed },
    { label: s.participants, value: stats?.survey_participants },
  ]
  const visualLabel = `${t.common.appName}: ${t.home.title1} ${t.home.title2}`

  return (
    <section className="relative -mt-[4.25rem] overflow-hidden pt-[4.25rem]">
      <AnimatedGradient />
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" aria-hidden />
      <NetworkParticles />
      <div className="container relative grid items-center gap-10 pb-10 pt-14 lg:grid-cols-[1.15fr_0.85fr] lg:pt-20">
        <div>
          <p data-after-title className="inline-flex items-center gap-2.5 rounded-full border bg-surface/70 px-3.5 py-1.5 text-xs text-muted-foreground backdrop-blur">
            <span className="size-1.5 rounded-full bg-gold" aria-hidden />
            {t.common.initiative}
          </p>
          <TextReveal
            lines={[t.home.title1, t.home.title2]}
            className="mt-6 text-[clamp(2.35rem,5.2vw,4.4rem)] font-bold uppercase leading-[1.02] tracking-[-0.035em]"
          />
          <p data-after-title className="mt-6 max-w-[36rem] text-lg leading-relaxed text-muted-foreground">{t.home.lead}</p>
          <div data-after-title className="mt-9 flex flex-wrap items-center gap-3">
            <Magnetic>
              <Button asChild size="lg"><Link to="/murojaat"><LockKeyhole aria-hidden /> {t.home.ctaReport}</Link></Button>
            </Magnetic>
            <Button asChild size="lg" variant="outline"><Link to="/sorovnomalar"><MessagesSquare aria-hidden /> {t.home.ctaSurvey}</Link></Button>
            <Button asChild variant="link" className="ml-1"><Link to="/loyiha-haqida">{t.home.ctaAbout}</Link></Button>
          </div>
        </div>

        <div className="relative mx-auto aspect-[5/6] w-full max-w-[460px] lg:max-w-none">
          {use3d ? (
            <Suspense fallback={<HeroFallback label={visualLabel} />}>
              <HeroScene label={visualLabel} />
            </Suspense>
          ) : (
            <HeroFallback label={visualLabel} />
          )}
        </div>
      </div>

      <div className="container relative pb-16">
        <div className="glass grid grid-cols-2 gap-px overflow-hidden rounded-xl shadow-soft md:grid-cols-4">
          {counters.map((c) => (
            <div key={c.label} className="bg-surface/40 px-5 py-5 dark:bg-transparent">
              <AnimatedCounter value={c.value ?? 0} format={formatNumber} className="block text-3xl font-semibold tracking-tight md:text-4xl" />
              <p className="mt-1 text-xs leading-snug text-muted-foreground md:text-sm">{c.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{s.note}</p>
      </div>
    </section>
  )
}

function Problems() {
  const { t } = useI18n()
  return (
    <section className="container grid gap-10 py-20 lg:grid-cols-[0.8fr_1.2fr]">
      <Reveal className="lg:sticky lg:top-28 lg:self-start">
        <h2 className="text-3xl md:text-4xl">{t.home.problems.title}</h2>
        <p className="mt-4 max-w-md text-muted-foreground">{t.home.problems.lead}</p>
      </Reveal>
      <Stagger as="ul" className="divide-y rounded-xl border bg-surface">
        {t.home.problems.items.map((item) => (
          <StaggerItem as="li" key={item} className="flex items-center gap-4 px-5 py-4">
            <EyeOff className="size-4 shrink-0 text-destructive/70" aria-hidden />
            <span className="text-[1.02rem]">{item}</span>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  )
}

function Bento() {
  const { t } = useI18n()
  const f = t.home.features
  const tile = 'group relative overflow-hidden rounded-xl border bg-surface p-6 shadow-soft transition-shadow hover:shadow-lift'
  return (
    <section className="container py-10">
      <Reveal><h2 className="max-w-2xl text-3xl md:text-4xl">{f.title}</h2></Reveal>
      <Stagger className="mt-10 grid gap-4 md:grid-cols-12">
        <StaggerItem className="md:col-span-7 md:row-span-2">
          <Link to="/murojaat" className="relative flex h-full min-h-[320px] flex-col justify-between overflow-hidden rounded-xl bg-navy p-7 text-white shadow-lift">
            <div className="absolute -right-24 -top-24 size-72 rounded-full bg-royal/40 blur-3xl" aria-hidden />
            <div className="absolute -bottom-28 left-10 size-64 rounded-full bg-emerald/25 blur-3xl" aria-hidden />
            <div className="relative">
              <ShieldCheck className="size-8 text-gold" aria-hidden />
              <h3 className="mt-5 text-2xl font-semibold text-white">{f.report.title}</h3>
              <p className="mt-2 max-w-md text-white/70">{f.report.text}</p>
            </div>
            <ol className="relative mt-8 grid gap-2 sm:grid-cols-5">
              {t.complaint.steps.map((s, i) => (
                <li key={s} className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/80">
                  <span className="mr-1.5 tabular text-gold">{i + 1}</span>{s}
                </li>
              ))}
            </ol>
          </Link>
        </StaggerItem>
        <StaggerItem className="md:col-span-5">
          <Link to="/sorovnomalar" className={`${tile} flex h-full flex-col`}>
            <MessagesSquare className="size-6 text-primary" aria-hidden />
            <h3 className="mt-4 text-lg font-semibold">{f.surveys.title}</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">{f.surveys.text}</p>
            <div className="mt-5 flex h-14 items-end gap-1.5" aria-hidden>
              {[38, 64, 46, 82, 58, 72, 44].map((h, i) => (
                <motion.span key={i} className="flex-1 rounded-t bg-gradient-to-t from-royal to-emerald/80" initial={{ height: 6 }} whileInView={{ height: `${h}%` }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] }} />
              ))}
            </div>
          </Link>
        </StaggerItem>
        <StaggerItem className="md:col-span-5">
          <Link to="/kabinet/viktorina" className={`${tile} flex h-full flex-col`}>
            <GraduationCap className="size-6 text-gold-600 dark:text-gold" aria-hidden />
            <h3 className="mt-4 text-lg font-semibold">{f.quiz.title}</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">{f.quiz.text}</p>
          </Link>
        </StaggerItem>
        {[
          { to: '/akademik-halollik', icon: BookOpen, ...f.library },
          { to: '/statistika', icon: LineChart, ...f.stats },
          { to: '/kabinet/yordam', icon: Bot, ...f.ai },
        ].map(({ to, icon: Icon, title, text }) => (
          <StaggerItem key={to} className="md:col-span-4">
            <Link to={to} className={`${tile} flex h-full flex-col`}>
              <Icon className="size-6 text-primary" aria-hidden />
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
              <ArrowUpRight className="absolute right-5 top-5 size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  )
}

function HowItWorks() {
  const { t } = useI18n()
  return (
    <section className="container py-20">
      <Reveal><h2 className="text-3xl md:text-4xl">{t.home.how.title}</h2></Reveal>
      <Stagger as="ol" className="relative mt-12 grid gap-8 md:grid-cols-4">
        <span className="absolute left-0 right-0 top-5 hidden h-px bg-gradient-to-r from-royal via-emerald to-gold md:block" aria-hidden />
        {t.home.how.steps.map((s, i) => (
          <StaggerItem as="li" key={s.title} className="relative">
            <span className="relative z-10 grid size-10 place-items-center rounded-full border-2 border-primary bg-background text-sm font-semibold tabular text-primary">{i + 1}</span>
            <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  )
}

function PrivacyMatrix() {
  const { t } = useI18n()
  const p = t.home.privacy
  return (
    <section className="container py-10">
      <div className="gradient-border overflow-hidden rounded-2xl p-6 md:p-10">
        <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr]">
          <Reveal>
            <LockKeyhole className="size-7 text-primary" aria-hidden />
            <h2 className="mt-4 text-3xl">{p.title}</h2>
            <p className="mt-4 text-muted-foreground">{p.lead}</p>
            <Button asChild variant="link" className="mt-5"><Link to="/sahifa/maxfiylik-siyosati">{t.footer.privacy}</Link></Button>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <caption className="sr-only">{p.title}</caption>
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th scope="col" className="py-3 pr-4 font-medium">{p.role}</th>
                    <th scope="col" className="py-3 pr-4 font-medium">{p.content}</th>
                    <th scope="col" className="py-3 font-medium">{p.identity}</th>
                  </tr>
                </thead>
                <tbody>
                  {p.rows.map((r, i) => (
                    <tr key={r.role} className="border-b last:border-0">
                      <th scope="row" className="py-4 pr-4 text-left font-medium">{r.role}</th>
                      <td className="py-4 pr-4 text-muted-foreground">{r.content}</td>
                      <td className="py-4">
                        <span className="inline-flex items-start gap-2">
                          {i !== 2 ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald" aria-hidden /> : <ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold-600 dark:text-gold" aria-hidden />}
                          {r.identity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

function LatestNews() {
  const { t, formatDate } = useI18n()
  const { data } = useQuery({
    queryKey: ['news', 'latest'],
    enabled: apiEnabled,
    queryFn: async () => {
      const { data, error } = await db.from('news').select('id,title,slug,excerpt,cover_image,category,published_at,is_demo').eq('status', 'published').order('published_at', { ascending: false }).limit(3)
      if (error) throw error
      return data as NewsItem[]
    },
  })
  if (!data?.length) return null
  return (
    <section className="container py-16">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-3xl">{t.home.newsTitle}</h2>
        <Button asChild variant="link"><Link to="/yangiliklar">{t.common.viewAll}</Link></Button>
      </div>
      <Stagger className="mt-8 grid gap-5 md:grid-cols-3">
        {data.map((n) => (
          <StaggerItem key={n.id}>
            <Link to={`/yangiliklar/${n.slug}`} className="group block h-full overflow-hidden rounded-xl border bg-surface shadow-soft">
              <div className="aspect-[16/9] overflow-hidden bg-muted">
                {n.cover_image && <img src={n.cover_image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
              </div>
              <div className="p-5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{t.news.categories[n.category as keyof typeof t.news.categories]}</span>
                  {n.is_demo && <Badge variant="warning">{t.common.demo}</Badge>}
                </div>
                <h3 className="mt-2 font-semibold leading-snug group-hover:text-primary">{n.title}</h3>
                <p className="mt-2 text-xs text-muted-foreground">{formatDate(n.published_at)}</p>
              </div>
            </Link>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  )
}

function Band() {
  const { t } = useI18n()
  return (
    <section className="container pb-6 pt-16">
      <Reveal className="relative overflow-hidden rounded-2xl bg-navy px-6 py-14 text-center text-white md:px-16">
        <AnimatedGradient className="opacity-70" />
        <div className="relative">
          <h2 className="text-3xl text-white md:text-4xl">{t.home.band.title}</h2>
          <p className="mx-auto mt-4 max-w-xl text-white/70">{t.home.band.text}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg"><Link to="/murojaat">{t.home.ctaReport}</Link></Button>
            <Button asChild size="lg" variant="outline" className="border-white/20 bg-white/5 text-white hover:bg-white/10"><Link to="/sorovnomalar">{t.home.ctaSurvey}</Link></Button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

export default function Home() {
  return (
    <>
      <Hero />
      <Problems />
      <Bento />
      <HowItWorks />
      <PrivacyMatrix />
      <LatestNews />
      <Band />
    </>
  )
}
