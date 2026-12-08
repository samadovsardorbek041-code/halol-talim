import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Radio } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { rpc, db } from '@/lib/api'
import type { ComplaintStatus } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'
import { AnimatedCounter, Stagger, StaggerItem } from '@/components/motion'
import { StatusBadge } from '@/components/complaints/parts'
import { PageHeader } from '@/components/layout/Layouts'
import { useRealtimeInvalidate } from './shared'

type Stats = { users_total: number; complaints_new: number; complaints_in_review: number; complaints_completed: number; avg_review_days: number | null; surveys_active: number; survey_participants: number; my_assigned_open: number }

export default function Overview() {
  const { t, f, formatDate } = useI18n()
  const { can } = useAuth()
  const o = t.admin.overview
  const canComplaints = can('complaints.view_all') || can('complaints.view_assigned')
  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: () => rpc<Stats>('admin_dashboard_stats'), refetchInterval: 60_000 })
  const latest = useQuery({
    queryKey: ['admin-latest'],
    enabled: canComplaints,
    queryFn: async () => {
      const { data, error } = await db.from('complaints').select('id,tracking_code,status,created_at,complaint_categories(code,title)').order('created_at', { ascending: false }).limit(8)
      if (error) throw error
      return data as unknown as { id: string; tracking_code: string; status: ComplaintStatus; created_at: string; complaint_categories: { code: string; title: string } | null }[]
    },
  })
  useRealtimeInvalidate('complaints', [['admin-stats'], ['admin-latest']])
  const s = stats.data
  const tiles = [
    { label: o.users, value: s?.users_total },
    { label: o.newComplaints, value: s?.complaints_new },
    { label: o.inReview, value: s?.complaints_in_review },
    { label: o.completed, value: s?.complaints_completed },
    { label: o.avgDays, value: s?.avg_review_days, days: true },
    { label: o.activeSurveys, value: s?.surveys_active },
    { label: o.participants, value: s?.survey_participants },
    { label: o.myAssigned, value: s?.my_assigned_open },
  ]
  return (
    <div>
      <PageHeader title={t.admin.nav.overview} actions={<span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><Radio className="size-3.5 animate-pulse text-emerald" aria-hidden />{o.live}</span>} />
      {stats.isLoading ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{tiles.map((x) => <Skeleton key={x.label} className="h-28" />)}</div> : (
        <Stagger className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {tiles.map((x) => (
            <StaggerItem key={x.label}>
              <Card className="h-full p-5">
                <p className="text-sm text-muted-foreground">{x.label}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight">
                  {x.days ? (x.value != null ? f(t.stats.days, { n: x.value }) : '—') : <AnimatedCounter value={x.value ?? 0} />}
                </p>
              </Card>
            </StaggerItem>
          ))}
        </Stagger>
      )}
      {canComplaints && (
        <Card className="mt-8 overflow-hidden">
          <div className="flex items-center justify-between p-5">
            <h2 className="text-lg font-semibold">{o.latest}</h2>
            <Button asChild variant="link"><Link to="/admin/murojaatlar">{t.common.viewAll}</Link></Button>
          </div>
          <Table>
            <THead><TR><TH>{t.complaint.list.code}</TH><TH>{t.complaint.list.category}</TH><TH>{t.common.status}</TH><TH>{t.admin.complaints.created}</TH></TR></THead>
            <TBody>
              {(latest.data ?? []).map((c) => (
                <TR key={c.id}>
                  <TD><Link className="font-medium tabular text-primary hover:underline" to={`/admin/murojaatlar/${c.id}`}>{c.tracking_code}</Link></TD>
                  <TD>{c.complaint_categories ? t.complaint.categories[c.complaint_categories.code as keyof typeof t.complaint.categories] ?? c.complaint_categories.title : '—'}</TD>
                  <TD><StatusBadge status={c.status} /></TD>
                  <TD className="text-muted-foreground">{formatDate(c.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
