import { Link, Navigate } from 'react-router-dom'
import { FileLock2, ShieldCheck, UserRoundCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Reveal } from '@/components/motion'
import { CategoryIcon } from '@/components/complaints/parts'
import { useReference } from '@/hooks/useData'

/** "Murojaat yuborish" — tizimga kirgan talaba to‘g‘ridan-to‘g‘ri shaklga o‘tadi */
export default function ReportLanding() {
  const { t } = useI18n()
  const { session, loading } = useAuth()
  const { categories } = useReference()
  if (!loading && session) return <Navigate to="/kabinet/murojaat/yangi" replace />
  const c = t.complaint
  return (
    <div className="container py-14">
      <Reveal className="max-w-3xl">
        <h1 className="text-4xl md:text-5xl">{t.nav.report}</h1>
        <p className="mt-5 text-lg text-muted-foreground">{c.privacyNotAnonymous}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg"><Link to="/kirish?next=/kabinet/murojaat/yangi">{t.nav.login}</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/royxatdan-otish">{t.nav.register}</Link></Button>
        </div>
      </Reveal>

      <div className="mt-14 grid gap-4 md:grid-cols-2">
        {(['confidential', 'unnamed'] as const).map((k) => (
          <Reveal key={k} className="rounded-xl border bg-surface p-6 shadow-soft">
            {k === 'confidential' ? <UserRoundCheck className="size-6 text-primary" aria-hidden /> : <FileLock2 className="size-6 text-emerald" aria-hidden />}
            <h2 className="mt-4 text-xl">{c.privacy[k].title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.privacy[k].text}</p>
          </Reveal>
        ))}
      </div>

      {categories.length > 0 && (
        <>
          <h2 className="mt-16 text-2xl">{c.categoryTitle}</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <li key={cat.id} className="flex items-start gap-3 rounded-lg border bg-surface p-4">
                <CategoryIcon name={cat.icon} className="mt-0.5 size-5 shrink-0 text-primary" />
                <div>
                  <p className="font-medium">{c.categories[cat.code as keyof typeof c.categories] ?? cat.title}</p>
                  <p className="text-xs text-muted-foreground">{c.categoryHints[cat.code as keyof typeof c.categoryHints] ?? cat.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="size-4 text-emerald" aria-hidden /><Link className="underline underline-offset-4" to="/sahifa/murojaatlarni-korib-chiqish">{t.footer.reviewProcedure}</Link></p>
    </div>
  )
}
