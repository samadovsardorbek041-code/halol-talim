import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlay'
import { Badge, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'

type Quiz = { id: string; title: string; description: string | null; passing_score: number; badge_name: string; status: 'draft' | 'published' | 'archived' }
type Q = { id: string; quiz_id: string; question_text: string; answer_options: string[]; correct_answer: number; explanation: string; topic: string | null; display_order: number }

export default function QuizzesAdmin() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const z = t.admin.quizzes
  const quizzes = useQuery({ queryKey: ['admin-quizzes'], queryFn: async () => ((await db.from('quizzes').select('*').order('created_at')).data ?? []) as Quiz[] })
  const [selected, setSelected] = useState<string | null>(null)
  const quizId = selected ?? quizzes.data?.[0]?.id
  const quiz = quizzes.data?.find((x) => x.id === quizId)
  const questions = useQuery({ queryKey: ['admin-quiz-q', quizId], enabled: Boolean(quizId), queryFn: async () => ((await db.from('quiz_questions').select('*').eq('quiz_id', quizId!).order('display_order')).data ?? []) as Q[] })
  const [meta, setMeta] = useState<Quiz | null>(null)
  const [edit, setEdit] = useState<(Omit<Q, 'answer_options'> & { options: string }) | null>(null)
  const [del, setDel] = useState<Q | null>(null)
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin-quizzes'] }); qc.invalidateQueries({ queryKey: ['admin-quiz-q'] }) }
  const onError = (e: unknown) => toast.error(errorMessage(t, e))

  const saveQuiz = useMutation({
    mutationFn: async (m: Quiz) => {
      const row = { title: m.title, description: m.description, passing_score: Number(m.passing_score), badge_name: m.badge_name, status: m.status }
      const res = m.id ? await db.from('quizzes').update(row).eq('id', m.id) : await db.from('quizzes').insert(row)
      if (res.error) throw res.error
    },
    onSuccess: () => { setMeta(null); refresh(); toast.success(t.common.saved) }, onError,
  })
  const saveQ = useMutation({
    mutationFn: async (d: NonNullable<typeof edit>) => {
      const options = d.options.split('\n').map((s) => s.trim()).filter(Boolean)
      if (options.length < 2 || d.correct_answer < 0 || d.correct_answer >= options.length) throw new Error(t.validation.required)
      const row = { quiz_id: quizId, question_text: d.question_text, answer_options: options, correct_answer: d.correct_answer, explanation: d.explanation, topic: d.topic || null, display_order: d.display_order }
      const res = d.id ? await db.from('quiz_questions').update(row).eq('id', d.id) : await db.from('quiz_questions').insert(row)
      if (res.error) throw res.error
    },
    onSuccess: () => { setEdit(null); refresh(); toast.success(t.common.saved) }, onError,
  })
  const removeQ = useMutation({
    mutationFn: async (q: Q) => { const { error } = await db.from('quiz_questions').delete().eq('id', q.id); if (error) throw error },
    onSuccess: () => { setDel(null); refresh() }, onError,
  })

  if (quizzes.isLoading) return <Skeleton className="h-96" />
  return (
    <div>
      <PageHeader title={z.title} actions={<Button onClick={() => setMeta({ id: '', title: '', description: '', passing_score: 70, badge_name: t.quiz.title, status: 'draft' })}><Plus aria-hidden />{t.common.create}</Button>} />
      <div className="mb-5 flex flex-wrap gap-2">
        {(quizzes.data ?? []).map((x) => (
          <button key={x.id} onClick={() => setSelected(x.id)} className={`rounded-full border px-3.5 py-1.5 text-sm ${x.id === quizId ? 'border-primary bg-primary text-white' : 'bg-surface'}`}>{x.title}</button>
        ))}
      </div>
      {quiz && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="font-semibold">{quiz.title}</p>
            <p className="text-sm text-muted-foreground">{z.passingScore}: {quiz.passing_score}% · {z.badge}: {quiz.badge_name}</p>
          </div>
          <div className="flex items-center gap-2"><Badge variant={quiz.status === 'published' ? 'success' : 'neutral'}>{t.common[quiz.status]}</Badge><Button size="sm" variant="outline" onClick={() => setMeta(quiz)}><Pencil aria-hidden />{t.common.edit}</Button></div>
        </Card>
      )}
      {quizId && (
        <Card className="p-6">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{t.admin.surveys.questions}</h2>
            <Button size="sm" onClick={() => setEdit({ id: '', quiz_id: quizId, question_text: '', options: '', correct_answer: 0, explanation: '', topic: '', display_order: (questions.data?.length ?? 0) + 1 })}><Plus aria-hidden />{t.common.add}</Button></div>
          <ol className="mt-4 grid gap-2">
            {(questions.data ?? []).map((q, i) => (
              <li key={q.id} className="flex items-start gap-3 rounded-lg border p-4">
                <span className="tabular text-muted-foreground">{i + 1}.</span>
                <div className="flex-1"><p className="font-medium">{q.question_text}</p><p className="mt-1 text-xs text-emerald-600 dark:text-emerald">✓ {q.answer_options[q.correct_answer]}</p></div>
                <Button size="icon-sm" variant="ghost" aria-label={t.common.edit} onClick={() => setEdit({ ...q, options: q.answer_options.join('\n'), topic: q.topic ?? '' })}><Pencil aria-hidden /></Button>
                <Button size="icon-sm" variant="ghost" aria-label={t.common.delete} onClick={() => setDel(q)}><Trash2 aria-hidden /></Button>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <Dialog open={Boolean(meta)} onOpenChange={(o) => !o && setMeta(null)}>
        <DialogContent closeLabel={t.common.close}>
          <DialogHeader><DialogTitle>{z.title}</DialogTitle></DialogHeader>
          {meta && (
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); saveQuiz.mutate(meta) }}>
              <Field id="qt" label={t.common.title}><Input id="qt" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></Field>
              <Field id="qd" label={t.common.description}><Textarea id="qd" rows={3} value={meta.description ?? ''} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="qp" label={z.passingScore}><Input id="qp" type="number" min={0} max={100} value={meta.passing_score} onChange={(e) => setMeta({ ...meta, passing_score: Number(e.target.value) })} /></Field>
                <Field id="qs" label={t.common.status}><SimpleSelect id="qs" value={meta.status} onChange={(v) => setMeta({ ...meta, status: v as Quiz['status'] })} options={(['draft', 'published', 'archived'] as const).map((s) => ({ value: s, label: t.common[s] }))} /></Field>
              </div>
              <Field id="qb" label={z.badge}><Input id="qb" value={meta.badge_name} onChange={(e) => setMeta({ ...meta, badge_name: e.target.value })} /></Field>
              <DialogFooter><Button type="submit" loading={saveQuiz.isPending}>{t.common.save}</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(edit)} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-xl" closeLabel={t.common.close}>
          <DialogHeader><DialogTitle>{z.question}</DialogTitle></DialogHeader>
          {edit && (
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); saveQ.mutate(edit) }}>
              <Field id="qq" label={z.question}><Textarea id="qq" rows={3} value={edit.question_text} onChange={(e) => setEdit({ ...edit, question_text: e.target.value })} /></Field>
              <Field id="qo" label={z.options}><Textarea id="qo" rows={4} value={edit.options} onChange={(e) => setEdit({ ...edit, options: e.target.value })} /></Field>
              <Field id="qc" label={z.correct}>
                <SimpleSelect id="qc" value={String(edit.correct_answer)} onChange={(v) => setEdit({ ...edit, correct_answer: Number(v) })} options={edit.options.split('\n').filter((s) => s.trim()).map((o, i) => ({ value: String(i), label: `${i + 1}. ${o.slice(0, 60)}` }))} />
              </Field>
              <Field id="qe" label={z.explanation}><Textarea id="qe" rows={3} value={edit.explanation} onChange={(e) => setEdit({ ...edit, explanation: e.target.value })} /></Field>
              <Field id="qtopic" label={z.topic}><SimpleSelect id="qtopic" value={edit.topic ?? ''} allowNone onChange={(v) => setEdit({ ...edit, topic: v })} options={Object.entries(t.library.categories).map(([k, v]) => ({ value: k, label: v }))} /></Field>
              <DialogFooter><Button type="submit" loading={saveQ.isPending}>{t.common.save}</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={Boolean(del)} onOpenChange={(o) => !o && setDel(null)} title={t.common.delete} description={del?.question_text} confirmLabel={t.common.delete} cancelLabel={t.common.cancel} destructive onConfirm={() => del && removeQ.mutate(del)} />
    </div>
  )
}
