import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { rpc, db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { Answer, Survey, SurveyQuestion, SurveyResults } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorBox, Skeleton } from '@/components/ui/misc'
import { Progress } from '@/components/ui/controls'
import { QuestionInput } from '@/components/surveys/QuestionInput'
import { SurveyResultsView } from '@/components/surveys/SurveyResultsView'
import { SuccessCheck } from '@/components/motion'

function isAnswered(q: SurveyQuestion, a: Answer | undefined) {
  if (!a) return false
  if (a.declined) return true
  if (['single', 'yes_no', 'scenario', 'multiple'].includes(q.question_type)) return (a.option_ids?.length ?? 0) > 0
  if (q.question_type === 'text') return Boolean(a.text?.trim())
  return typeof a.value === 'number'
}

export default function SurveyTake() {
  const { id } = useParams()
  const { t, f } = useI18n()
  const qc = useQueryClient()
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [submitting, setSubmitting] = useState(false)
  const [justVoted, setJustVoted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const survey = useQuery({
    queryKey: ['survey', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const [{ data: s, error: e1 }, { data: qs, error: e2 }, voted] = await Promise.all([
        db.from('surveys').select('*').eq('id', id!).single(),
        db.from('survey_questions').select('*, survey_options(*)').eq('survey_id', id!).order('display_order'),
        rpc<string[]>('my_survey_participation'),
      ])
      if (e1) throw e1
      if (e2) throw e2
      return { survey: s as Survey, questions: qs as SurveyQuestion[], participated: (voted ?? []).includes(id!) }
    },
  })
  const showResults = justVoted || survey.data?.participated
  const results = useQuery({
    queryKey: ['survey-results', id],
    enabled: Boolean(showResults),
    refetchInterval: 20_000,
    queryFn: () => rpc<SurveyResults>('get_survey_results', { p_survey_id: id }),
  })

  const questions = survey.data?.questions ?? []
  const q = questions[index]
  const progress = useMemo(() => (questions.length ? Math.round((Object.keys(answers).filter((k) => isAnswered(questions.find((x) => x.id === k)!, answers[k])).length / questions.length) * 100) : 0), [answers, questions])

  if (survey.error) return <ErrorBox message={errorMessage(t, survey.error)} />
  if (survey.isLoading || !survey.data) return <Skeleton className="h-96" />
  const s = survey.data.survey

  const next = () => {
    if (q.is_required && !isAnswered(q, answers[q.id])) return setError(t.surveys.requiredAnswer)
    setError(null)
    setIndex((i) => Math.min(i + 1, questions.length - 1))
  }
  const submit = async () => {
    if (q.is_required && !isAnswered(q, answers[q.id])) return setError(t.surveys.requiredAnswer)
    const missing = questions.findIndex((x) => x.is_required && !isAnswered(x, answers[x.id]))
    if (missing >= 0) {
      setIndex(missing)
      return setError(t.surveys.requiredAnswer)
    }
    setSubmitting(true)
    try {
      const payload = Object.values(answers).filter((a) => isAnswered(questions.find((x) => x.id === a.question_id)!, a))
      await rpc('submit_survey', { p_survey_id: id, p_answers: payload })
      setJustVoted(true)
      qc.invalidateQueries({ queryKey: ['surveys'] })
      qc.invalidateQueries({ queryKey: ['my-dashboard'] })
      toast.success(t.surveys.submitted)
    } catch (e) {
      toast.error(errorMessage(t, e))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Button asChild variant="link" className="mb-4"><Link to="/kabinet/sorovnomalar"><ArrowLeft aria-hidden />{t.student.nav.surveys}</Link></Button>
      <h1 className="text-3xl">{s.title}</h1>
      {s.description && <p className="mt-3 text-muted-foreground">{s.description}</p>}
      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-3.5 text-emerald" aria-hidden />{t.surveys.anonymityNote}</p>

      {showResults ? (
        <div className="mt-8">
          {justVoted && <div className="mb-6 flex items-center gap-4"><SuccessCheck size={56} /><p className="font-medium">{t.surveys.submitted}</p></div>}
          {!justVoted && <p className="mb-6 text-sm text-muted-foreground">{t.surveys.alreadyVoted}</p>}
          {results.data ? <SurveyResultsView results={results.data} /> : results.error ? <ErrorBox message={errorMessage(t, results.error)} /> : <Skeleton className="h-72" />}
        </div>
      ) : s.status !== 'active' ? (
        <ErrorBox message={t.errors.SURVEY_NOT_ACTIVE} />
      ) : (
        <Card className="mt-8 p-6 md:p-8">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{f(t.surveys.questionOf, { i: index + 1, n: questions.length })}</span>
            <span className="tabular">{progress}%</span>
          </div>
          <Progress value={progress} className="mt-2" aria-label={`${progress}%`} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={q.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }} className="mt-8">
              <h2 id={`q-${q.id}`} className="text-xl leading-snug">{q.question_text}{!q.is_required && <span className="ml-2 text-sm font-normal text-muted-foreground">({t.common.optional})</span>}</h2>
              {q.help_text && <p className="mt-2 text-sm text-muted-foreground">{q.help_text}</p>}
              <div className="mt-6">
                <QuestionInput q={q} value={answers[q.id]} onChange={(a) => { setAnswers((all) => ({ ...all, [q.id]: a })); setError(null) }} />
              </div>
            </motion.div>
          </AnimatePresence>
          {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
          <div className="mt-8 flex items-center justify-between border-t pt-6">
            {index > 0 ? <Button variant="ghost" onClick={() => { setError(null); setIndex((i) => i - 1) }}>{t.common.back}</Button> : <span />}
            {index < questions.length - 1 ? <Button onClick={next}>{t.common.next}</Button> : <Button onClick={submit} loading={submitting}>{t.surveys.submit}</Button>}
          </div>
        </Card>
      )}
    </div>
  )
}
