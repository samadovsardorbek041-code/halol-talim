import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, MessagesSquare } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { apiEnabled, db } from '@/lib/api'
import type { Survey } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Badge, EmptyState, Skeleton } from '@/components/ui/misc'
import { Reveal, Stagger, StaggerItem } from '@/components/motion'
import { PageHeader } from '@/components/layout/Layouts'

export function useSurveyList() {
  return useQuery({
    queryKey: ['surveys', 'list'],
    enabled: apiEnabled,
    queryFn: async () => {
      const { data, error } = await db.from('surveys').select('*').in('status', ['active', 'paused', 'closed']).order('created_at', { ascending: false })
      if (error) throw error
      return data as Survey[]
    },
  })
}

export default function SurveysPublic() {
  const { t, f, formatDate } = useI18n()
  const { session } = useAuth()
  const { data, isLoading } = useSurveyList()
  return (
    <div className="container py-14">
      <Reveal><PageHeader title={t.surveys.publicTitle} text={t.surveys.lead} /></Reveal>
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : !data?.length ? (
        <EmptyState icon={MessagesSquare} title={t.surveys.empty} />
      ) : (
        <Stagger className="grid gap-4 md:grid-cols-2">
          {data.map((s) => (
            <StaggerItem key={s.id} className="flex flex-col rounded-xl border bg-surface p-6 shadow-soft">
              <div className="flex items-center gap-2">
                {s.status === 'active' ? <Badge variant="success">{t.common.active}</Badge> : <Badge variant="neutral">{s.status === 'paused' ? t.surveys.paused : t.surveys.closed}</Badge>}
                {s.is_demo && <Badge variant="warning">{t.common.demo}</Badge>}
              </div>
              <h2 className="mt-3 text-xl">{s.title}</h2>
              {s.description && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{s.description}</p>}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
                {s.end_date && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarClock className="size-3.5" aria-hidden />{f(t.surveys.closesOn, { date: formatDate(s.end_date) })}</span>}
                {s.status === 'active' ? (
                  <Button asChild size="sm"><Link to={session ? `/kabinet/sorovnomalar/${s.id}` : `/kirish?next=/kabinet/sorovnomalar/${s.id}`}>{session ? t.surveys.take : t.surveys.loginToVote}</Link></Button>
                ) : s.results_published ? (
                  <Button asChild size="sm" variant="outline"><Link to={`/statistika#survey-${s.id}`}>{t.surveys.results}</Link></Button>
                ) : null}
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </div>
  )
}
