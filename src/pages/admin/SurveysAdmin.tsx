import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BarChart3, FileSpreadsheet, FileText, MessageSquareText, Pause, Pencil, Play, Plus, Square, Megaphone } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { rpc, db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { exportPdf, exportXlsx, exportCsv, type Column } from '@/lib/export'
import type { Survey, SurveyResults } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/overlay'
import { Badge, EmptyState, Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'
import { SurveyResultsView } from '@/components/surveys/SurveyResultsView'
import { PageHeader } from '@/components/layout/Layouts'

type FlatRow = { question: string; option: string; count: number; percent: string }

function flatten(r: SurveyResults): FlatRow[] {
  const rows: FlatRow[] = []
  for (const q of r.questions) {
    const base = Math.max(1, q.answered)
    for (const o of q.options) rows.push({ question: q.text, option: o.text, count: Number(o.count), percent: `${Math.round((Number(o.count) / base) * 100)}%` })
    if (q.average != null) rows.push({ question: q.text, option: 'O‘rtacha', count: Number(q.average), percent: '' })
    if (q.type === 'text') rows.push({ question: q.text, option: 'Ochiq javoblar soni', count: q.text_count, percent: '' })
  }
  return rows
}

function ResultsDialog({ survey, onClose }: { survey: Survey; onClose: () => void }) {
  const { t, f } = useI18n()
  const { can } = useAuth()
  const s = t.admin.surveys
  const results = useQuery({ queryKey: ['survey-results', survey.id], queryFn: () => rpc<SurveyResults>('get_survey_results', { p_survey_id: survey.id }) })
  const [texts, setTexts] = useState<{ q: string; answers: string[]; suppressed: boolean } | null>(null)
  const canExport = can('surveys.export') || can('analytics.export')
  const columns: Column<FlatRow>[] = [
    { header: s.questionText, value: (r) => r.question }, { header: s.options, value: (r) => r.option },
    { header: t.common.total, value: (r) => r.count }, { header: '%', value: (r) => r.percent },
  ]
  const doExport = async (format: 'pdf' | 'xlsx' | 'csv') => {
    if (!results.data) return
    try {
      await rpc('log_export', { p_entity_type: 'survey', p_entity_id: survey.id, p_format: format, p_contains_personal_data: false })
      const rows = flatten(results.data)
      const name = `sorovnoma-${survey.id.slice(0, 8)}`
      if (format === 'csv') exportCsv(name, rows, columns)
      if (format === 'xlsx') await exportXlsx(name, [{ title: survey.title, rows, columns }])
      if (format === 'pdf') await exportPdf(name, survey.title, `${f(t.surveys.respondents, { n: results.data.total ?? 0 })} · HALOL TA’LIM`, [{ heading: t.surveys.results, rows, columns }])
    } catch (e) {
      toast.error(errorMessage(t, e))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl" closeLabel={t.common.close}>
        <DialogHeader><DialogTitle>{survey.title}</DialogTitle></DialogHeader>
        {canExport && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => doExport('pdf')}><FileText aria-hidden />{s.exportPdf}</Button>
            <Button size="sm" variant="outline" onClick={() => doExport('xlsx')}><FileSpreadsheet aria-hidden />{s.exportXlsx}</Button>
            <Button size="sm" variant="ghost" onClick={() => doExport('csv')}>CSV</Button>
          </div>
        )}
        {results.data ? (
          <>
            <SurveyResultsView results={results.data} />
            {results.data.questions.filter((q) => q.type === 'text').map((q) => (
              <Button key={q.id} variant="outline" size="sm" onClick={async () => {
                try {
                  const r = await rpc<{ suppressed: boolean; answers: string[] }>('admin_get_survey_text_answers', { p_question_id: q.id })
                  setTexts({ q: q.text, answers: r.answers ?? [], suppressed: r.suppressed })
                } catch (e) { toast.error(errorMessage(t, e)) }
              }}><MessageSquareText aria-hidden />{s.showTextAnswers}: {q.text.slice(0, 40)}…</Button>
            ))}
            {texts && (
              <Card className="p-5">
                <p className="font-medium">{texts.q}</p>
                {texts.suppressed ? <p className="mt-2 text-sm text-muted-foreground">{f(t.surveys.suppressed, { k: results.data.min_group_size })}</p> : (
                  <ul className="mt-3 grid gap-2">{texts.answers.map((a, i) => <li key={i} className="rounded-md bg-muted/60 p-3 text-sm">{a}</li>)}</ul>
                )}
              </Card>
            )}
          </>
        ) : <Skeleton className="h-72" />}
      </DialogContent>
    </Dialog>
  )
}

export default function SurveysAdmin() {
  const { t, formatDate } = useI18n()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const s = t.admin.surveys
  const [results, setResults] = useState<Survey | null>(null)
  const { data, isLoading } = useQuery({
    queryKey: ['admin-surveys'],
    queryFn: async () => {
      const { data, error } = await db.from('surveys').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data as Survey[]
    },
  })
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Survey> }) => {
      const { error } = await db.from('surveys').update(patch).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-surveys'] }); qc.invalidateQueries({ queryKey: ['surveys'] }); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await db.from('surveys').insert({ title: s.new, status: 'draft' }).select('id').single()
      if (error) throw error
      return data.id as string
    },
    onSuccess: (id) => navigate(`/admin/sorovnomalar/${id}`),
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const tone = { draft: 'neutral', active: 'success', paused: 'warning', closed: 'navy' } as const

  return (
    <div>
      <PageHeader title={s.title} actions={<Button onClick={() => create.mutate()} loading={create.isPending}><Plus aria-hidden />{s.new}</Button>} />
      {isLoading ? <Skeleton className="h-80" /> : !data?.length ? <EmptyState title={t.surveys.empty} /> : (
        <Card className="overflow-hidden">
          <Table>
            <THead><TR><TH>{t.common.title}</TH><TH>{t.common.status}</TH><TH>{s.dates}</TH><TH>{t.surveys.results}</TH><TH className="text-right">{t.common.actions}</TH></TR></THead>
            <TBody>
              {data.map((sv) => (
                <TR key={sv.id}>
                  <TD className="max-w-[320px]"><Link to={`/admin/sorovnomalar/${sv.id}`} className="font-medium hover:text-primary">{sv.title}</Link>{sv.is_demo && <Badge variant="warning" className="ml-2">{t.common.demo}</Badge>}</TD>
                  <TD><Badge variant={tone[sv.status]}>{s.statuses[sv.status]}</Badge></TD>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(sv.start_date)} — {formatDate(sv.end_date)}</TD>
                  <TD>{sv.results_published ? <Badge variant="success"><Megaphone />{t.common.published}</Badge> : <Badge variant="outline">{t.common.draft}</Badge>}</TD>
                  <TD className="whitespace-nowrap text-right">
                    <Button size="icon-sm" variant="ghost" aria-label={t.surveys.results} onClick={() => setResults(sv)}><BarChart3 aria-hidden /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={t.common.edit} onClick={() => navigate(`/admin/sorovnomalar/${sv.id}`)}><Pencil aria-hidden /></Button>
                    {sv.status !== 'active' && sv.status !== 'closed' && <Button size="icon-sm" variant="ghost" aria-label={s.activate} title={s.activate} onClick={() => update.mutate({ id: sv.id, patch: { status: 'active' } })}><Play aria-hidden /></Button>}
                    {sv.status === 'active' && <Button size="icon-sm" variant="ghost" aria-label={s.pause} title={s.pause} onClick={() => update.mutate({ id: sv.id, patch: { status: 'paused' } })}><Pause aria-hidden /></Button>}
                    {sv.status !== 'closed' && sv.status !== 'draft' && <Button size="icon-sm" variant="ghost" aria-label={s.close} title={s.close} onClick={() => update.mutate({ id: sv.id, patch: { status: 'closed' } })}><Square aria-hidden /></Button>}
                    <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: sv.id, patch: { results_published: !sv.results_published } })}>{sv.results_published ? s.unpublishResults : s.publishResults}</Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
      {results && <ResultsDialog survey={results} onClose={() => setResults(null)} />}
    </div>
  )
}
