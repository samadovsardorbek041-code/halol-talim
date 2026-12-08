import { useState } from 'react'
import { BarChart3, EyeOff, PieChart as PieIcon, CircleDot } from 'lucide-react'
import { motion } from 'framer-motion'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { DonutChart, HorizontalBars, Legend, PieChartSimple, TrendChart } from '@/components/charts/Charts'
import { AnimatedCounter } from '@/components/motion'
import type { SurveyResults } from '@/lib/types'

type View = 'donut' | 'pie' | 'bars'

function QuestionResult({ q, total }: { q: SurveyResults['questions'][number]; total: number }) {
  const { t, f } = useI18n()
  const multi = q.type === 'multiple'
  const [view, setView] = useState<View>(multi ? 'bars' : 'donut')
  const data = q.options.map((o) => ({ name: o.text, value: Number(o.count) }))
  const views: { v: View; icon: typeof BarChart3 }[] = [{ v: 'donut', icon: CircleDot }, { v: 'pie', icon: PieIcon }, { v: 'bars', icon: BarChart3 }]

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-4">
        <h3 className="text-base font-semibold leading-snug">{q.text}</h3>
        {data.length > 0 && !multi && (
          <div className="flex shrink-0 gap-1 rounded-full bg-muted p-1" role="group" aria-label={t.surveys.comparison}>
            {views.map(({ v, icon: Icon }) => (
              <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={cn('grid size-7 place-items-center rounded-full transition-colors', view === v ? 'bg-surface text-primary shadow-soft' : 'text-muted-foreground')}>
                <Icon className="size-3.5" aria-hidden /><span className="sr-only">{v}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {f(t.surveys.respondents, { n: q.answered })}
        {q.declined > 0 && ` · ${f(t.surveys.declined, { n: q.declined })}`}
      </p>

      {data.length > 0 && (
        <div className={cn('mt-5 grid items-center gap-6', view !== 'bars' && 'md:grid-cols-[220px_1fr]')}>
          {view === 'donut' && <DonutChart data={data} label={q.text} height={200} />}
          {view === 'pie' && <PieChartSimple data={data} label={q.text} height={200} />}
          {view === 'bars' ? (
            <div className="grid gap-3">
              {data.map((d, i) => {
                const pct = total ? Math.round((d.value / Math.max(1, q.answered)) * 100) : 0
                return (
                  <div key={d.name}>
                    <div className="mb-1 flex justify-between gap-3 text-sm"><span>{d.name}</span><span className="tabular font-medium"><AnimatedCounter value={pct} />%</span></div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                      <motion.div className="h-full rounded-full" style={{ background: i % 2 ? '#10B981' : '#2563EB' }} initial={{ width: 0 }} whileInView={{ width: `${pct}%` }} viewport={{ once: true }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: i * 0.05 }} />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <Legend data={data} />
          )}
        </div>
      )}

      {(q.type === 'rating' || q.type === 'slider') && (
        <div className="mt-5 grid gap-5 md:grid-cols-[160px_1fr] md:items-center">
          <div>
            <p className="text-4xl font-semibold tabular text-primary">{q.average ?? '—'}</p>
            <p className="text-xs text-muted-foreground">{q.type === 'rating' ? `/ ${q.settings.max ?? 5}` : `/ ${q.settings.max ?? 100}`}</p>
          </div>
          {q.distribution && (
            <HorizontalBars label={q.text} height={q.distribution.length * 34 + 20} data={q.distribution.map((d) => ({ name: q.type === 'slider' ? `${d.value}–${d.value + 20}` : String(d.value), value: Number(d.count) }))} colorBy={(i) => (i >= (q.distribution!.length - 2) ? '#10B981' : '#2563EB')} />
          )}
        </div>
      )}

      {q.type === 'text' && <p className="mt-4 text-sm text-muted-foreground">{f(t.surveys.textAnswers, { n: q.text_count })}</p>}
    </Card>
  )
}

export function SurveyResultsView({ results }: { results: SurveyResults }) {
  const { t, f } = useI18n()
  if (results.suppressed) {
    return (
      <Card className="flex items-start gap-4 p-6">
        <EyeOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">{f(t.surveys.suppressed, { k: results.min_group_size })}</p>
      </Card>
    )
  }
  const total = results.total ?? 0
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">{f(t.surveys.respondents, { n: total })}</span>
        {results.small_sample && <span className="text-xs text-gold-600 dark:text-gold-400">{f(t.surveys.smallSample, { k: results.min_group_size })}</span>}
      </div>
      {results.trend.length > 1 && (
        <Card className="p-6">
          <h3 className="text-base font-semibold">{t.surveys.trend}</h3>
          <TrendChart area label={t.surveys.trend} xKey="date" height={180} data={results.trend.map((d) => ({ date: d.date.slice(5), count: Number(d.count) }))} lines={[{ key: 'count', name: t.surveys.results, color: '#2563EB' }]} />
        </Card>
      )}
      {results.questions.map((q) => <QuestionResult key={q.id} q={q} total={total} />)}
    </div>
  )
}
