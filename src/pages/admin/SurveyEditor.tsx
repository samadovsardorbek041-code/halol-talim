import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, GripVertical, Lock, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useReference } from '@/hooks/useData'
import { rpc, db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { QuestionType, Survey, SurveyQuestion, SurveyResults } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Switch } from '@/components/ui/controls'
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlay'
import { Badge, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'
import { ImageUpload } from './shared'

const TYPES: QuestionType[] = ['single', 'multiple', 'yes_no', 'rating', 'slider', 'text', 'scenario']
const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')

type QDraft = { id?: string; question_text: string; help_text: string; question_type: QuestionType; is_required: boolean; is_sensitive: boolean; settings: SurveyQuestion['settings']; options: string[] }

export default function SurveyEditor() {
  const { id } = useParams()
  const { t, f } = useI18n()
  const ref = useReference()
  const qc = useQueryClient()
  const s = t.admin.surveys
  const survey = useQuery({
    queryKey: ['admin-survey', id],
    queryFn: async () => {
      const [{ data: sv, error }, { data: qs, error: e2 }, res] = await Promise.all([
        db.from('surveys').select('*').eq('id', id!).single(),
        db.from('survey_questions').select('*, survey_options(*)').eq('survey_id', id!).order('display_order'),
        rpc<SurveyResults>('get_survey_results', { p_survey_id: id }).catch(() => null),
      ])
      if (error) throw error
      if (e2) throw e2
      return { survey: sv as Survey, questions: qs as SurveyQuestion[], votes: res?.total ?? 0 }
    },
  })
  const [meta, setMeta] = useState({ title: '', description: '', cover_image: null as string | null, start_date: '', end_date: '', audience_faculty_id: '', audience_course: '' })
  const [q, setQ] = useState<QDraft | null>(null)
  const [del, setDel] = useState<SurveyQuestion | null>(null)

  useEffect(() => {
    const sv = survey.data?.survey
    if (!sv) return
    setMeta({ title: sv.title, description: sv.description ?? '', cover_image: sv.cover_image, start_date: local(sv.start_date), end_date: local(sv.end_date), audience_faculty_id: sv.audience_faculty_id ?? '', audience_course: sv.audience_course ? String(sv.audience_course) : '' })
  }, [survey.data?.survey])

  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin-survey', id] }); qc.invalidateQueries({ queryKey: ['admin-surveys'] }) }
  const saveMeta = useMutation({
    mutationFn: async () => {
      const { error } = await db.from('surveys').update({
        title: meta.title.trim(), description: meta.description.trim() || null, cover_image: meta.cover_image,
        start_date: meta.start_date ? new Date(meta.start_date).toISOString() : null, end_date: meta.end_date ? new Date(meta.end_date).toISOString() : null,
        audience_faculty_id: meta.audience_faculty_id || null, audience_course: meta.audience_course ? Number(meta.audience_course) : null,
      }).eq('id', id!)
      if (error) throw error
    },
    onSuccess: () => { refresh(); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const saveQuestion = useMutation({
    mutationFn: async (d: QDraft) => {
      const order = d.id ? undefined : (survey.data?.questions.length ?? 0) + 1
      const row = { survey_id: id, question_text: d.question_text.trim(), help_text: d.help_text.trim() || null, question_type: d.question_type, is_required: d.is_required, is_sensitive: d.is_sensitive, settings: d.settings, ...(order ? { display_order: order } : {}) }
      const res = d.id ? await db.from('survey_questions').update(row).eq('id', d.id).select('id').single() : await db.from('survey_questions').insert(row).select('id').single()
      if (res.error) throw res.error
      const qid = res.data.id as string
      await db.from('survey_options').delete().eq('question_id', qid)
      const opts = d.question_type === 'yes_no' && d.options.filter(Boolean).length === 0 ? [t.common.yes, t.common.no] : d.options.map((o) => o.trim()).filter(Boolean)
      const needsOptions = ['single', 'multiple', 'yes_no', 'scenario'].includes(d.question_type)
      const rows = needsOptions ? [...opts.map((o, i) => ({ question_id: qid, option_text: o, display_order: i + 1, is_decline: false })), ...(d.is_sensitive ? [{ question_id: qid, option_text: t.surveys.decline, display_order: 99, is_decline: true }] : [])] : []
      if (rows.length) {
        const { error } = await db.from('survey_options').insert(rows)
        if (error) throw error
      }
    },
    onSuccess: () => { setQ(null); refresh(); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const removeQuestion = useMutation({
    mutationFn: async (qq: SurveyQuestion) => { const { error } = await db.from('survey_questions').delete().eq('id', qq.id); if (error) throw error },
    onSuccess: () => { setDel(null); refresh() },
    onError: (e) => toast.error(errorMessage(t, e)),
  })

  if (survey.isLoading || !survey.data) return <Skeleton className="h-[600px]" />
  const locked = survey.data.votes > 0
  const editQ = (qq?: SurveyQuestion) => setQ(qq ? {
    id: qq.id, question_text: qq.question_text, help_text: qq.help_text ?? '', question_type: qq.question_type, is_required: qq.is_required, is_sensitive: qq.is_sensitive, settings: qq.settings ?? {},
    options: (qq.survey_options ?? []).filter((o) => !o.is_decline).sort((a, b) => a.display_order - b.display_order).map((o) => o.option_text),
  } : { question_text: '', help_text: '', question_type: 'single', is_required: true, is_sensitive: false, settings: {}, options: ['', ''] })

  return (
    <div>
      <Button asChild variant="link" className="mb-4"><Link to="/admin/sorovnomalar"><ArrowLeft aria-hidden />{s.title}</Link></Button>
      <PageHeader title={meta.title || s.new} actions={<Badge variant="outline">{s.statuses[survey.data.survey.status]}</Badge>} />
      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="grid content-start gap-4 p-6">
          <Field id="title" label={t.common.title}><Input id="title" value={meta.title} onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))} /></Field>
          <Field id="desc" label={t.common.description}><Textarea id="desc" rows={3} value={meta.description} onChange={(e) => setMeta((m) => ({ ...m, description: e.target.value }))} /></Field>
          <Field id="cover" label={s.cover}><ImageUpload value={meta.cover_image} onChange={(url) => setMeta((m) => ({ ...m, cover_image: url }))} prefix="surveys" label={t.admin.news.upload} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="start" label={s.start}><Input id="start" type="datetime-local" value={meta.start_date} onChange={(e) => setMeta((m) => ({ ...m, start_date: e.target.value }))} /></Field>
            <Field id="end" label={s.end}><Input id="end" type="datetime-local" value={meta.end_date} onChange={(e) => setMeta((m) => ({ ...m, end_date: e.target.value }))} /></Field>
          </div>
          <p className="text-sm font-medium">{s.audience}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <SimpleSelect value={meta.audience_faculty_id} allowNone noneLabel={s.audienceAll} onChange={(v) => setMeta((m) => ({ ...m, audience_faculty_id: v }))} options={ref.faculties.map((x) => ({ value: x.id, label: x.name }))} placeholder={s.audienceAll} />
            <SimpleSelect value={meta.audience_course} allowNone noneLabel={s.audienceAll} onChange={(v) => setMeta((m) => ({ ...m, audience_course: v }))} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: f(t.auth.register.courseN, { n }) }))} placeholder={s.audienceCourse} />
          </div>
          <div><Button onClick={() => saveMeta.mutate()} loading={saveMeta.isPending}>{t.common.save}</Button></div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{s.questions}</h2>
            {!locked && <Button size="sm" onClick={() => editQ()}><Plus aria-hidden />{s.addQuestion}</Button>}
          </div>
          {locked && <p className="mt-3 flex items-center gap-2 rounded-md bg-gold-100 p-3 text-sm text-navy"><Lock className="size-4" aria-hidden />{s.lockedAfterVotes}</p>}
          <ol className="mt-4 grid gap-2">
            {survey.data.questions.map((qq, i) => (
              <li key={qq.id} className="flex items-start gap-3 rounded-lg border p-4">
                <GripVertical className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-medium"><span className="mr-2 tabular text-muted-foreground">{i + 1}.</span>{qq.question_text}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="outline">{s.types[qq.question_type]}</Badge>
                    {qq.is_required && <Badge variant="neutral">{t.common.required}</Badge>}
                    {qq.is_sensitive && <Badge variant="warning">{t.surveys.decline}</Badge>}
                  </div>
                </div>
                {!locked && (
                  <div className="flex shrink-0">
                    <Button size="icon-sm" variant="ghost" aria-label={t.common.edit} onClick={() => editQ(qq)}><Pencil aria-hidden /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={t.common.delete} onClick={() => setDel(qq)}><Trash2 aria-hidden /></Button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Dialog open={Boolean(q)} onOpenChange={(o) => !o && setQ(null)}>
        <DialogContent className="max-w-xl" closeLabel={t.common.close}>
          <DialogHeader><DialogTitle>{s.questions}</DialogTitle></DialogHeader>
          {q && (
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (q.question_text.trim().length < 3) return toast.error(t.validation.required); saveQuestion.mutate(q) }}>
              <Field id="qt" label={s.questionText}><Textarea id="qt" rows={2} value={q.question_text} onChange={(e) => setQ({ ...q, question_text: e.target.value })} /></Field>
              <Field id="qh" label={s.helpText} optional={t.common.optional}><Input id="qh" value={q.help_text} onChange={(e) => setQ({ ...q, help_text: e.target.value })} /></Field>
              <Field id="qtype" label={s.type}><SimpleSelect id="qtype" value={q.question_type} onChange={(v) => setQ({ ...q, question_type: v as QuestionType })} options={TYPES.map((x) => ({ value: x, label: s.types[x] }))} /></Field>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm"><Switch checked={q.is_required} onCheckedChange={(v) => setQ({ ...q, is_required: v })} />{t.common.required}</label>
                <label className="flex items-center gap-2 text-sm"><Switch checked={q.is_sensitive} onCheckedChange={(v) => setQ({ ...q, is_sensitive: v })} />{s.sensitive}</label>
              </div>
              {['single', 'multiple', 'yes_no', 'scenario'].includes(q.question_type) && (
                <div className="grid gap-2">
                  <p className="text-sm font-medium">{s.options}</p>
                  {q.options.map((o, i) => (
                    <div key={i} className="flex gap-2">
                      <Input aria-label={`${s.options} ${i + 1}`} value={o} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                      <Button type="button" size="icon" variant="ghost" aria-label={t.common.delete} onClick={() => setQ({ ...q, options: q.options.filter((_, j) => j !== i) })}><X aria-hidden /></Button>
                    </div>
                  ))}
                  <Button type="button" size="sm" variant="outline" onClick={() => setQ({ ...q, options: [...q.options, ''] })}><Plus aria-hidden />{s.addOption}</Button>
                </div>
              )}
              {q.question_type === 'multiple' && <Field id="maxc" label={s.maxChoices}><Input id="maxc" type="number" min={1} value={q.settings.max_choices ?? ''} onChange={(e) => setQ({ ...q, settings: { ...q.settings, max_choices: e.target.value ? Number(e.target.value) : undefined } })} /></Field>}
              {(q.question_type === 'rating' || q.question_type === 'slider') && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input aria-label="min_label" placeholder="min label" value={q.settings.min_label ?? ''} onChange={(e) => setQ({ ...q, settings: { ...q.settings, min_label: e.target.value } })} />
                  <Input aria-label="max_label" placeholder="max label" value={q.settings.max_label ?? ''} onChange={(e) => setQ({ ...q, settings: { ...q.settings, max_label: e.target.value } })} />
                </div>
              )}
              <DialogFooter><Button type="button" variant="ghost" onClick={() => setQ(null)}>{t.common.cancel}</Button><Button type="submit" loading={saveQuestion.isPending}>{t.common.save}</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={Boolean(del)} onOpenChange={(o) => !o && setDel(null)} title={t.common.delete} description={del?.question_text} confirmLabel={t.common.delete} cancelLabel={t.common.cancel} destructive onConfirm={() => del && removeQuestion.mutate(del)} />
    </div>
  )
}
