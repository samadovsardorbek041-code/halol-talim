import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Award, BookOpen, CheckCircle2, Download, GraduationCap, RotateCcw, XCircle } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { rpc, db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { downloadCertificate } from '@/lib/certificate'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { Progress } from '@/components/ui/controls'
import { AnimatedCounter } from '@/components/motion'
import { PageHeader } from '@/components/layout/Layouts'

type QuizData = { id: string; title: string; description: string | null; passing_score: number; badge_name: string; questions: { id: string; question_text: string; answer_options: string[]; topic: string | null }[] }
type Check = { correct: boolean; correct_answer: number; explanation: string }
type Result = { score: number; correct: number; total: number; level: 'beginner' | 'basic' | 'good' | 'expert'; passed: boolean; certificate_code: string | null; badge_name: string; quiz_title: string; wrong_topics: string[] }

function ScoreRing({ value }: { value: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 120 120" className="size-40" aria-hidden>
      <circle cx="60" cy="60" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="10" />
      <motion.circle cx="60" cy="60" r={r} fill="none" stroke="url(#ring)" strokeWidth="10" strokeLinecap="round" transform="rotate(-90 60 60)" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }} />
      <defs><linearGradient id="ring" x1="0" x2="1"><stop offset="0" stopColor="#2563EB" /><stop offset="1" stopColor="#10B981" /></linearGradient></defs>
    </svg>
  )
}

export default function Quiz() {
  const { t, f, formatDate } = useI18n()
  const { profile } = useAuth()
  const qc = useQueryClient()
  const z = t.quiz
  const quizId = useQuery({
    queryKey: ['quiz-id'],
    queryFn: async () => {
      const { data, error } = await db.from('quizzes').select('id').eq('status', 'published').order('created_at').limit(1).maybeSingle()
      if (error) throw error
      return data?.id as string | undefined
    },
  })
  const quiz = useQuery({ queryKey: ['quiz', quizId.data], enabled: Boolean(quizId.data), queryFn: () => rpc<QuizData>('get_quiz', { p_quiz_id: quizId.data }) })
  const history = useQuery({
    queryKey: ['quiz-history'],
    queryFn: async () => {
      const { data, error } = await db.from('quiz_results').select('score, level, certificate_code, completed_at').order('completed_at', { ascending: false }).limit(5)
      if (error) throw error
      return (data ?? []) as { score: number; level: string; certificate_code: string | null; completed_at: string }[]
    },
  })

  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [check, setCheck] = useState<Check | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)

  if (quizId.isLoading || (quizId.data && quiz.isLoading)) return <Skeleton className="h-96" />
  if (!quiz.data) return <EmptyState icon={GraduationCap} title={z.title} text={t.errors.notFound} />
  const qz = quiz.data
  const q = qz.questions[i]

  const start = () => { setPhase('play'); setI(0); setAnswers({}); setPicked(null); setCheck(null); setResult(null) }
  const doCheck = async () => {
    if (picked == null) return
    setBusy(true)
    try {
      setCheck(await rpc<Check>('check_quiz_answer', { p_question_id: q.id, p_answer: picked }))
      setAnswers((a) => ({ ...a, [q.id]: picked }))
    } catch (e) {
      toast.error(errorMessage(t, e))
    } finally {
      setBusy(false)
    }
  }
  const next = async () => {
    if (i < qz.questions.length - 1) {
      setI(i + 1); setPicked(null); setCheck(null)
      return
    }
    setBusy(true)
    try {
      const r = await rpc<Result>('submit_quiz', { p_quiz_id: qz.id, p_answers: answers })
      setResult(r)
      setPhase('done')
      qc.invalidateQueries({ queryKey: ['quiz-history'] })
      qc.invalidateQueries({ queryKey: ['my-dashboard'] })
    } catch (e) {
      toast.error(errorMessage(t, e))
    } finally {
      setBusy(false)
    }
  }

  if (phase === 'intro') {
    return (
      <div>
        <PageHeader title={z.title} text={z.lead} icon={GraduationCap} />
        <Card className="p-8">
          <p className="text-muted-foreground">{qz.description}</p>
          <Button size="lg" className="mt-6" onClick={start}>{z.start}</Button>
          <p className="mt-4 text-xs text-muted-foreground">{z.rewardNote}</p>
        </Card>
        {!!history.data?.length && (
          <Card className="mt-5 p-6">
            <ul className="divide-y text-sm">
              {history.data.map((h) => (
                <li key={h.completed_at} className="flex items-center justify-between py-2.5">
                  <span>{formatDate(h.completed_at)} · {z.levels[h.level as Result['level']]}</span>
                  <span className="font-medium tabular">{h.score}%{h.certificate_code && <Award className="ml-2 inline size-4 text-gold" aria-label={z.certificate} />}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    )
  }

  if (phase === 'done' && result) {
    const holder = profile ? `${profile.first_name} ${profile.last_name}` : ''
    return (
      <div>
        <PageHeader title={z.resultTitle} icon={GraduationCap} />
        <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
          <Card className="flex flex-col items-center p-8 text-center">
            <div className="relative">
              <ScoreRing value={result.score} />
              <div className="absolute inset-0 grid place-items-center"><span className="text-4xl font-semibold"><AnimatedCounter value={result.score} />%</span></div>
            </div>
            <dl className="mt-6 grid w-full grid-cols-2 gap-4 text-sm">
              <div><dt className="text-muted-foreground">{z.correctCount}</dt><dd className="mt-1 text-lg font-semibold tabular">{result.correct} / {result.total}</dd></div>
              <div><dt className="text-muted-foreground">{z.level}</dt><dd className="mt-1 text-lg font-semibold">{z.levels[result.level]}</dd></div>
            </dl>
            {result.passed && (
              <motion.div initial={{ scale: 0.6, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14, delay: 0.6 }} className="mt-8 flex items-center gap-3 rounded-full bg-navy py-2 pl-2 pr-5 text-white">
                <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-gold-400 to-gold-600"><Award className="size-5 text-navy" aria-hidden /></span>
                <span className="text-left"><span className="block text-xs text-white/60">{z.badge}</span><span className="text-sm font-medium">{result.badge_name}</span></span>
              </motion.div>
            )}
          </Card>
          <div className="grid gap-5">
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{z.recommendations}</h2>
              {result.wrong_topics.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{z.recommendationsNone}</p> : (
                <ul className="mt-3 grid gap-2">
                  {result.wrong_topics.map((topic) => (
                    <li key={topic}><Link to={`/akademik-halollik?b=${topic}`} className="flex items-center gap-3 rounded-md border px-3.5 py-3 text-sm hover:border-primary/50"><BookOpen className="size-4 text-primary" aria-hidden />{t.library.categories[topic as keyof typeof t.library.categories] ?? topic}</Link></li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{z.certificate}</h2>
              {result.passed && result.certificate_code ? (
                <>
                  <p className="mt-2 text-sm text-muted-foreground tabular">{result.certificate_code}</p>
                  <Button className="mt-4" onClick={() => downloadCertificate({
                    holder, quizTitle: result.quiz_title, score: result.score, code: result.certificate_code!, date: formatDate(new Date()),
                    verifyUrl: `${window.location.origin}/sertifikat/${result.certificate_code}`,
                    labels: { title: 'SERTIFIKAT', subtitle: z.certificate, score: z.score, code: 'Kod', verify: t.footer.verifyCertificate, initiative: t.common.initiative },
                  })}><Download aria-hidden />{z.downloadCertificate}</Button>
                </>
              ) : <p className="mt-2 text-sm text-muted-foreground">{f(z.notPassed, { n: qz.passing_score })}</p>}
            </Card>
            <Button variant="outline" onClick={start}><RotateCcw aria-hidden />{z.retry}</Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center justify-between text-sm text-muted-foreground"><span>{z.title}</span><span className="tabular">{f(z.questionOf, { i: i + 1, n: qz.questions.length })}</span></div>
      <Progress value={((i + (check ? 1 : 0)) / qz.questions.length) * 100} className="mt-2" />
      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.25 }}>
          <Card className="mt-6 p-6 md:p-8">
            <h1 className="text-xl leading-snug md:text-2xl">{q.question_text}</h1>
            <div role="radiogroup" aria-label={q.question_text} className="mt-6 grid gap-2.5">
              {q.answer_options.map((opt, idx) => {
                const isPicked = picked === idx
                const isCorrect = check && check.correct_answer === idx
                const isWrong = check && isPicked && !check.correct
                return (
                  <button key={idx} type="button" role="radio" aria-checked={isPicked} disabled={Boolean(check)} onClick={() => setPicked(idx)}
                    className={cn('flex items-center gap-3 rounded-lg border px-4 py-3.5 text-left transition-[background-color,border-color] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isCorrect ? 'border-emerald bg-emerald-100 dark:bg-emerald/15' : isWrong ? 'border-destructive bg-destructive/10' : isPicked ? 'border-primary bg-accent' : 'bg-surface hover:border-primary/40')}>
                    <span className="grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold">{String.fromCharCode(65 + idx)}</span>
                    <span className="flex-1">{opt}</span>
                    {isCorrect && <CheckCircle2 className="size-5 text-emerald" aria-label={z.correct} />}
                    {isWrong && <XCircle className="size-5 text-destructive" aria-label={z.incorrect} />}
                  </button>
                )
              })}
            </div>
            <AnimatePresence>
              {check && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden" role="status">
                  <div className={cn('mt-5 rounded-lg p-4 text-sm', check.correct ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald/10 dark:text-emerald' : 'bg-muted')}>
                    <p className="font-semibold">{check.correct ? z.correct : z.incorrect} — {z.explanation}</p>
                    <p className="mt-1.5 leading-relaxed text-foreground/80">{check.explanation}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="mt-6 flex justify-end">
              {!check ? <Button onClick={doCheck} disabled={picked == null} loading={busy}>{z.check}</Button> : <Button onClick={next} loading={busy}>{i < qz.questions.length - 1 ? z.next : z.finish}</Button>}
            </div>
          </Card>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
