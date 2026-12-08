import { Link } from 'react-router-dom'
import { CheckCircle2, MessagesSquare } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, EmptyState, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'
import { Stagger, StaggerItem } from '@/components/motion'
import { useOpenSurveys } from './Dashboard'

export default function Surveys() {
  const { t, f, formatDate } = useI18n()
  const { profile } = useAuth()
  const { data, isLoading } = useOpenSurveys()
  const inAudience = (s: { audience_faculty_id: string | null; audience_course: number | null }) =>
    (!s.audience_faculty_id || s.audience_faculty_id === profile?.faculty_id) && (!s.audience_course || s.audience_course === profile?.course)
  return (
    <div>
      <PageHeader title={t.student.nav.surveys} text={t.surveys.lead} />
      {isLoading ? <Skeleton className="h-60" /> : !data?.length ? <EmptyState icon={MessagesSquare} title={t.surveys.empty} /> : (
        <Stagger className="grid gap-4 md:grid-cols-2">
          {data.map((s) => (
            <StaggerItem key={s.id}>
              <Card className="flex h-full flex-col p-6">
                <div className="flex items-center gap-2">
                  {s.participated ? <Badge variant="success"><CheckCircle2 />{t.surveys.participated}</Badge> : <Badge>{t.common.active}</Badge>}
                  {s.end_date && <span className="text-xs text-muted-foreground">{f(t.surveys.closesOn, { date: formatDate(s.end_date) })}</span>}
                </div>
                <h2 className="mt-3 text-lg font-semibold">{s.title}</h2>
                {s.description && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{s.description}</p>}
                <div className="mt-auto pt-5">
                  {!inAudience(s) ? <p className="text-xs text-muted-foreground">{t.surveys.notInAudience}</p> : (
                    <Button asChild size="sm" variant={s.participated ? 'outline' : 'default'}><Link to={`/kabinet/sorovnomalar/${s.id}`}>{s.participated ? t.surveys.results : t.surveys.take}</Link></Button>
                  )}
                </div>
              </Card>
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </div>
  )
}
