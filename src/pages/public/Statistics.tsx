import { useQuery } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { useI18n } from '@/i18n'
import { apiEnabled, rpc, db } from '@/lib/api'
import type { Survey, SurveyResults } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/misc'
import { AnimatedCounter, Reveal } from '@/components/motion'
import { GroupedBars } from '@/components/charts/Charts'
import { SurveyResultsView } from '@/components/surveys/SurveyResultsView'
import { PageHeader } from '@/components/layout/Layouts'

type PublicStatistics = {
  min_group_size: number
  totals: { received: number; reviewed: number; confirmed: number; not_confirmed: number; avg_review_days: number | null; quiz_completions: number; certificates: number; survey_participants: number }
  monthly: { month: string; received: number; confirmed: number }[]
  categories: { code: string; title: string; received: number | null }[]
}

function PublishedSurvey({ survey }: { survey: Survey }) {
  const { data } = useQuery({ queryKey: ['survey-results', survey.id], queryFn: () => rpc<SurveyResults>('get_survey_results', { p_survey_id: survey.id }) })
  return (
    <section id={`survey-${survey.id}`} className="scroll-mt-28">
      <h3 className="mb-4 text-xl">{survey.title}</h3>
      {data ? <SurveyResultsView results={data} /> : <Skeleton className="h-60" />}
    </section>
  )
}

export default function Statistics() {
  const { t, f, formatNumber } = useI18n()
  const s = t.stats
  const { data, isLoading } = useQuery({ queryKey: ['public-statistics'], enabled: apiEnabled, queryFn: () => rpc<PublicStatistics>('get_public_statistics') })
  const { data: published } = useQuery({
    queryKey: ['surveys', 'published'],
    enabled: apiEnabled,
    queryFn: async () => {
      const { data, error } = await db.from('surveys').select('*').eq('results_published', true).order('created_at', { ascending: false })
      if (error) throw error
      return data as Survey[]
    },
  })

  const k = data?.min_group_size ?? 5
  const tiles = [
    { label: s.received, value: data?.totals.received },
    { label: s.reviewed, value: data?.totals.reviewed },
    { label: s.confirmed, value: data?.totals.confirmed },
    { label: s.notConfirmed, value: data?.totals.not_confirmed },
  ]

  return (
    <div className="container py-14">
      <Reveal><PageHeader title={s.title} text={s.lead} /></Reveal>
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tiles.map((x) => (
              <Card key={x.label} className="p-5">
                <AnimatedCounter value={x.value ?? 0} format={formatNumber} className="text-3xl font-semibold" />
                <p className="mt-1 text-sm text-muted-foreground">{x.label}</p>
              </Card>
            ))}
          </div>
          <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{s.confirmedNote}</p>

          <div className="mt-10 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{s.monthly}</h2>
              <GroupedBars
                label={s.monthly}
                data={(data?.monthly ?? []).map((m) => ({ name: m.month.slice(2).replace('-', '.'), received: Number(m.received), confirmed: Number(m.confirmed) }))}
                keys={[{ key: 'received', name: s.received, color: '#2563EB' }, { key: 'confirmed', name: s.confirmed, color: '#10B981' }]}
              />
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{s.categories}</h2>
              <ul className="mt-4 grid gap-2.5 text-sm">
                {(data?.categories ?? []).map((c) => (
                  <li key={c.code} className="flex items-center justify-between gap-3 border-b pb-2.5 last:border-0">
                    <span className="text-muted-foreground">{t.complaint.categories[c.code as keyof typeof t.complaint.categories] ?? c.title}</span>
                    <span className="tabular font-medium">{c.received ?? <span className="text-xs font-normal text-muted-foreground">{f(t.common.lessThan, { n: k })}</span>}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-muted-foreground">{f(s.suppressedNote, { k })}</p>
            </Card>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <Card className="p-5"><p className="text-2xl font-semibold">{data?.totals.avg_review_days != null ? f(s.days, { n: data.totals.avg_review_days }) : '—'}</p><p className="mt-1 text-sm text-muted-foreground">{s.avgDays}</p></Card>
            <Card className="p-5"><p className="text-2xl font-semibold tabular">{formatNumber(data?.totals.quiz_completions ?? 0)}</p><p className="mt-1 text-sm text-muted-foreground">{s.quizCompletions}</p></Card>
            <Card className="p-5"><p className="text-2xl font-semibold tabular">{formatNumber(data?.totals.certificates ?? 0)}</p><p className="mt-1 text-sm text-muted-foreground">{s.certificates}</p></Card>
          </div>
        </>
      )}

      <h2 className="mt-16 text-2xl">{s.surveyResults}</h2>
      {published?.length ? (
        <div className="mt-6 grid gap-12">{published.map((sv) => <PublishedSurvey key={sv.id} survey={sv} />)}</div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{s.noData}</p>
      )}
    </div>
  )
}
