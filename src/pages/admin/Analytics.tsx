import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FileSpreadsheet, FileText, Info } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { rpc } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { exportCsv, exportPdf, exportXlsx, type Column } from '@/lib/export'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/misc'
import { DonutChart, GroupedBars, HorizontalBars, Legend, TrendChart } from '@/components/charts/Charts'
import { PageHeader } from '@/components/layout/Layouts'
import { StatTile } from './shared'

type A = {
  period: { from: string; to: string }
  monthly: { month: string; received: number; confirmed: number; not_confirmed: number; avg_days: number | null }[]
  categories: { code: string; title: string; received: number; confirmed: number }[]
  faculties: { faculty: string; received: number; confirmed: number }[]
  efficiency: { resolved: number; open: number; avg_days: number | null; median_days: number | null }
  surveys: { id: string; title: string; status: string; participants: number }[]
  cheating_reasons: { option: string; count: number }[]
  trust: { average: number | null; answers: number }
  education: { quiz_attempts: number; quiz_avg_score: number | null; certificates: number; articles_published: number; quiz_monthly: { month: string; attempts: number }[] }
}

export default function Analytics() {
  const { t, f } = useI18n()
  const { can } = useAuth()
  const an = t.admin.analytics
  const today = new Date().toISOString().slice(0, 10)
  const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)
  const [range, setRange] = useState({ from: yearAgo, to: today })
  const { data, isLoading } = useQuery({ queryKey: ['admin-analytics', range], queryFn: () => rpc<A>('admin_analytics', { p_from: range.from, p_to: range.to }) })
  const cat = (code: string, title: string) => t.complaint.categories[code as keyof typeof t.complaint.categories] ?? title

  const doExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    if (!data) return
    try {
      await rpc('log_export', { p_entity_type: 'analytics', p_entity_id: `${range.from}..${range.to}`, p_format: format, p_contains_personal_data: false })
      type R = { a: string; b: string | number; c: string | number }
      const monthly: R[] = data.monthly.map((m) => ({ a: m.month, b: m.received, c: m.confirmed }))
      const cats: R[] = data.categories.map((c) => ({ a: cat(c.code, c.title), b: c.received, c: c.confirmed }))
      const facs: R[] = data.faculties.map((x) => ({ a: x.faculty, b: x.received, c: x.confirmed }))
      const cols = (h: string): Column<R>[] => [{ header: h, value: (r) => r.a }, { header: t.stats.received, value: (r) => r.b }, { header: t.stats.confirmed, value: (r) => r.c }]
      const name = `hisobot-${range.from}-${range.to}`
      if (format === 'csv') exportCsv(name, [...monthly, ...cats, ...facs], cols(an.title))
      if (format === 'xlsx') await exportXlsx(name, [{ title: an.monthly, rows: monthly, columns: cols(t.common.date) }, { title: an.categories, rows: cats, columns: cols(an.categories) }, { title: an.faculties, rows: facs, columns: cols(t.auth.register.faculty) }])
      if (format === 'pdf') await exportPdf(name, an.title, `${range.from} — ${range.to} · HALOL TA’LIM · ${an.exportNote}`, [{ heading: an.monthly, rows: monthly, columns: cols(t.common.date) }, { heading: an.categories, rows: cats, columns: cols(an.categories) }, { heading: an.faculties, rows: facs, columns: cols(t.auth.register.faculty) }])
    } catch (e) {
      toast.error(errorMessage(t, e))
    }
  }

  return (
    <div>
      <PageHeader title={an.title} actions={can('analytics.export') && (
        <>
          <Button size="sm" variant="outline" onClick={() => doExport('pdf')}><FileText aria-hidden />PDF</Button>
          <Button size="sm" variant="outline" onClick={() => doExport('xlsx')}><FileSpreadsheet aria-hidden />Excel</Button>
          <Button size="sm" variant="ghost" onClick={() => doExport('csv')}>CSV</Button>
        </>
      )} />
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs text-muted-foreground">{t.common.from}<Input type="date" value={range.from} max={range.to} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
        <label className="grid gap-1 text-xs text-muted-foreground">{t.common.to}<Input type="date" value={range.to} max={today} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><Info className="size-3.5" aria-hidden />{an.exportNote}</p>
      </div>
      {isLoading || !data ? <Skeleton className="h-[600px]" /> : (
        <div className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label={an.resolved} value={data.efficiency.resolved} />
            <StatTile label={an.open} value={data.efficiency.open} />
            <StatTile label={t.stats.avgDays} value={data.efficiency.avg_days != null ? f(t.stats.days, { n: data.efficiency.avg_days }) : '—'} hint={data.efficiency.median_days != null ? `${an.median}: ${f(t.stats.days, { n: data.efficiency.median_days })}` : undefined} />
            <StatTile label={an.trust} value={data.trust.average != null ? `${data.trust.average} / 5` : '—'} hint={f(t.surveys.respondents, { n: data.trust.answers })} />
          </div>
          <Card className="p-6">
            <h2 className="text-lg font-semibold">{an.monthly}</h2>
            <GroupedBars label={an.monthly} data={data.monthly.map((m) => ({ name: m.month, received: Number(m.received), confirmed: Number(m.confirmed), not_confirmed: Number(m.not_confirmed) }))}
              keys={[{ key: 'received', name: t.stats.received, color: '#2563EB' }, { key: 'confirmed', name: t.stats.confirmed, color: '#10B981' }, { key: 'not_confirmed', name: t.stats.notConfirmed, color: '#A3B4CC' }]} />
          </Card>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{an.categories}</h2>
              <div className="mt-4 grid items-center gap-6 md:grid-cols-[200px_1fr]">
                <DonutChart label={an.categories} height={200} data={data.categories.map((c) => ({ name: cat(c.code, c.title), value: Number(c.received) }))} />
                <Legend data={data.categories.map((c) => ({ name: cat(c.code, c.title), value: Number(c.received) }))} />
              </div>
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{an.efficiency}</h2>
              <TrendChart label={an.efficiency} xKey="month" data={data.monthly.map((m) => ({ month: m.month, avg: m.avg_days == null ? null : Number(m.avg_days) }))} lines={[{ key: 'avg', name: t.stats.avgDays, color: '#D4AF37' }]} />
            </Card>
          </div>
          <Card className="p-6">
            <h2 className="text-lg font-semibold">{an.faculties}</h2>
            <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{an.facultyNote}</p>
            <GroupedBars label={an.faculties} height={300} data={data.faculties.map((x) => ({ name: x.faculty.length > 22 ? `${x.faculty.slice(0, 22)}…` : x.faculty, received: Number(x.received), confirmed: Number(x.confirmed) }))}
              keys={[{ key: 'received', name: t.stats.received, color: '#2563EB' }, { key: 'confirmed', name: t.stats.confirmed, color: '#10B981' }]} />
          </Card>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{an.reasons}</h2>
              <HorizontalBars label={an.reasons} data={data.cheating_reasons.map((r) => ({ name: r.option, value: Number(r.count) }))} />
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{an.surveys}</h2>
              <HorizontalBars label={an.surveys} data={data.surveys.map((s) => ({ name: s.title.length > 26 ? `${s.title.slice(0, 26)}…` : s.title, value: Number(s.participants) }))} colorBy={() => '#2563EB'} />
            </Card>
          </div>
          <Card className="p-6">
            <h2 className="text-lg font-semibold">{an.education}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <StatTile label={an.quizAttempts} value={data.education.quiz_attempts} />
              <StatTile label={an.avgScore} value={data.education.quiz_avg_score != null ? `${data.education.quiz_avg_score}%` : '—'} />
              <StatTile label={t.stats.certificates} value={data.education.certificates} />
              <StatTile label={t.library.title} value={data.education.articles_published} />
            </div>
            <TrendChart area label={an.education} xKey="month" height={200} data={data.education.quiz_monthly.map((m) => ({ month: m.month, attempts: Number(m.attempts) }))} lines={[{ key: 'attempts', name: an.attempts, color: '#10B981' }]} />
          </Card>
        </div>
      )}
    </div>
  )
}
