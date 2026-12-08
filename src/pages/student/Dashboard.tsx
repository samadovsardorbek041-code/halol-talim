import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, ClipboardList, FilePlus2, GraduationCap, Hourglass, MessagesSquare } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { rpc, db } from '@/lib/api'
import type { MyComplaintRow, Survey } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { AnimatedCounter, Stagger, StaggerItem } from '@/components/motion'
import { StatusBadge } from '@/components/complaints/parts'

type DashboardData = { complaints_total: number; complaints_in_progress: number; complaints_completed: number; surveys_participated: number; quiz_best_score: number | null; unread_notifications: number }

export function useMyComplaints() {
  return useQuery({ queryKey: ['my-complaints'], queryFn: () => rpc<MyComplaintRow[]>('get_my_complaints') })
}

export function useOpenSurveys() {
  return useQuery({
    queryKey: ['surveys', 'open-for-me'],
    queryFn: async () => {
      const [{ data: surveys, error }, done] = await Promise.all([
        db.from('surveys').select('*').eq('status', 'active').order('created_at', { ascending: false }),
        rpc<string[]>('my_survey_participation'),
      ])
      if (error) throw error
      const voted = new Set(done ?? [])
      return (surveys as Survey[]).map((s) => ({ ...s, participated: voted.has(s.id) }))
    },
  })
}

export default function Dashboard() {
  const { t, f, formatDate } = useI18n()
  const { profile } = useAuth()
  const { data } = useQuery({ queryKey: ['my-dashboard'], queryFn: () => rpc<DashboardData>('get_my_dashboard') })
  const complaints = useMyComplaints()
  const surveys = useOpenSurveys()
  const c = t.student.cards
  const cards = [
    { label: c.sent, value: data?.complaints_total, icon: ClipboardList, tone: 'text-primary' },
    { label: c.inProgress, value: data?.complaints_in_progress, icon: Hourglass, tone: 'text-gold-600 dark:text-gold' },
    { label: c.completed, value: data?.complaints_completed, icon: CheckCircle2, tone: 'text-emerald' },
    { label: c.surveys, value: data?.surveys_participated, icon: MessagesSquare, tone: 'text-primary' },
  ]
  const pending = (surveys.data ?? []).filter((s) => !s.participated)

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl md:text-4xl">{f(t.student.welcome, { name: profile?.first_name ?? '' })}</h1>
          <p className="mt-2 text-muted-foreground">{t.student.welcomeText}</p>
        </div>
        <Button asChild><Link to="/kabinet/murojaat/yangi"><FilePlus2 aria-hidden />{t.student.nav.newComplaint}</Link></Button>
      </div>

      <Stagger className="mt-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <StaggerItem key={label}>
            <Card className="h-full p-5">
              <Icon className={`size-5 ${tone}`} aria-hidden />
              <AnimatedCounter value={value ?? 0} className="mt-4 block text-3xl font-semibold" />
              <p className="mt-1 text-sm text-muted-foreground">{label}</p>
            </Card>
          </StaggerItem>
        ))}
      </Stagger>

      <div className="mt-8 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t.student.recent}</h2>
            <Button asChild variant="link"><Link to="/kabinet/murojaatlar">{t.common.viewAll}</Link></Button>
          </div>
          {complaints.isLoading ? <Skeleton className="mt-4 h-40" /> : !complaints.data?.length ? (
            <EmptyState className="mt-4" icon={ClipboardList} title={t.student.noComplaints} action={<Button asChild size="sm"><Link to="/kabinet/murojaat/yangi">{t.student.nav.newComplaint}</Link></Button>} />
          ) : (
            <ul className="mt-4 divide-y">
              {complaints.data.slice(0, 5).map((cm) => (
                <li key={cm.id}>
                  <Link to={`/kabinet/murojaatlar/${cm.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3.5 hover:text-primary">
                    <span>
                      <span className="block font-medium tabular">{cm.tracking_code}</span>
                      <span className="text-sm text-muted-foreground">{t.complaint.categories[cm.category_code as keyof typeof t.complaint.categories] ?? cm.category_title} · {formatDate(cm.created_at)}</span>
                    </span>
                    <StatusBadge status={cm.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid gap-5">
          <Card className="p-6">
            <h2 className="text-lg font-semibold">{t.student.activeSurveys}</h2>
            {surveys.isLoading ? <Skeleton className="mt-4 h-24" /> : !pending.length ? (
              <p className="mt-3 text-sm text-muted-foreground">{t.surveys.empty}</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {pending.slice(0, 4).map((s) => (
                  <li key={s.id}>
                    <Link to={`/kabinet/sorovnomalar/${s.id}`} className="flex items-center justify-between gap-3 rounded-md border px-3.5 py-3 text-sm hover:border-primary/50">
                      <span className="font-medium">{s.title}</span><ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="relative overflow-hidden bg-navy p-6 text-white">
            <GraduationCap className="size-6 text-gold" aria-hidden />
            <h2 className="mt-3 text-lg font-semibold text-white">{t.student.quizCta}</h2>
            {data?.quiz_best_score != null && <p className="mt-1 text-sm text-white/70">{f(t.student.bestScore, { n: data.quiz_best_score })}</p>}
            <Button asChild size="sm" className="mt-4"><Link to="/kabinet/viktorina">{t.quiz.start}</Link></Button>
          </Card>
        </div>
      </div>
    </div>
  )
}
