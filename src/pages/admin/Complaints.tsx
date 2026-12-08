import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Info, Search } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { useReference } from '@/hooks/useData'
import { db } from '@/lib/api'
import { STATUS_ORDER, type ComplaintStatus, type PrivacyLevel } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { SimpleSelect } from '@/components/ui/select'
import { Badge, EmptyState, Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'
import { StatusBadge } from '@/components/complaints/parts'
import { PageHeader } from '@/components/layout/Layouts'
import { useRealtimeInvalidate, useStaff } from './shared'

type Row = {
  id: string; tracking_code: string; status: ComplaintStatus; privacy_level: PrivacyLevel; created_at: string; assigned_reviewer_id: string | null
  complaint_categories: { code: string; title: string } | null; faculties: { name: string } | null
}
const PAGE = 25

export default function Complaints() {
  const { t, f, formatDate } = useI18n()
  const { can } = useAuth()
  const ref = useReference()
  const staff = useStaff(can('complaints.view_all'))
  const a = t.admin.complaints
  const [filters, setFilters] = useState({ q: '', status: '', category: '', faculty: '', from: '', to: '', reviewer: '' })
  const [page, setPage] = useState(0)
  const set = (k: keyof typeof filters, v: string) => { setFilters((s) => ({ ...s, [k]: v })); setPage(0) }

  const key = ['admin-complaints', filters, page]
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      let q = db.from('complaints').select('id,tracking_code,status,privacy_level,created_at,assigned_reviewer_id,complaint_categories(code,title),faculties(name)', { count: 'exact' })
      if (filters.q.trim()) q = q.ilike('tracking_code', `%${filters.q.trim().toUpperCase()}%`)
      if (filters.status) q = q.eq('status', filters.status)
      if (filters.category) q = q.eq('category_id', filters.category)
      if (filters.faculty) q = q.eq('faculty_id', filters.faculty)
      if (filters.from) q = q.gte('created_at', filters.from)
      if (filters.to) q = q.lte('created_at', `${filters.to}T23:59:59`)
      if (filters.reviewer === 'none') q = q.is('assigned_reviewer_id', null)
      else if (filters.reviewer) q = q.eq('assigned_reviewer_id', filters.reviewer)
      const { data, error, count } = await q.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) throw error
      return { rows: data as unknown as Row[], count: count ?? 0 }
    },
  })
  useRealtimeInvalidate('complaints', [['admin-complaints']])
  const staffName = (id: string | null) => (id ? staff.data?.find((s) => s.user_id === id)?.name ?? '—' : a.unassigned)
  const reviewers = (staff.data ?? []).filter((s) => s.roles.some((r) => r === 'case_reviewer' || r === 'university_admin'))
  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / PAGE))

  return (
    <div>
      <PageHeader title={a.title} />
      <p className="mb-5 flex items-center gap-2 text-sm text-muted-foreground"><Info className="size-4" aria-hidden />{a.notGuilt}</p>
      <Card className="mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="relative xl:col-span-2">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label={a.search} placeholder={a.search} className="pl-9" value={filters.q} onChange={(e) => set('q', e.target.value)} />
        </div>
        <SimpleSelect value={filters.status} allowNone noneLabel={`${a.status}: ${t.common.all}`} onChange={(v) => set('status', v)} options={STATUS_ORDER.map((s) => ({ value: s, label: t.complaint.statuses[s] }))} placeholder={a.status} />
        <SimpleSelect value={filters.category} allowNone noneLabel={`${a.category}: ${t.common.all}`} onChange={(v) => set('category', v)} options={ref.categories.map((c) => ({ value: c.id, label: t.complaint.categories[c.code as keyof typeof t.complaint.categories] ?? c.title }))} placeholder={a.category} />
        <SimpleSelect value={filters.faculty} allowNone noneLabel={`${a.faculty}: ${t.common.all}`} onChange={(v) => set('faculty', v)} options={ref.faculties.map((x) => ({ value: x.id, label: x.name }))} placeholder={a.faculty} />
        <Input type="date" aria-label={t.common.from} value={filters.from} onChange={(e) => set('from', e.target.value)} />
        <Input type="date" aria-label={t.common.to} value={filters.to} onChange={(e) => set('to', e.target.value)} />
        {can('complaints.view_all') && (
          <SimpleSelect value={filters.reviewer} allowNone noneLabel={`${a.reviewer}: ${t.common.all}`} onChange={(v) => set('reviewer', v)} options={[{ value: 'none', label: a.unassigned }, ...reviewers.map((r) => ({ value: r.user_id, label: r.name }))]} placeholder={a.reviewer} />
        )}
      </Card>
      {isLoading ? <Skeleton className="h-96" /> : !data?.rows.length ? <EmptyState icon={ClipboardList} title={a.empty} /> : (
        <Card className="overflow-hidden">
          <Table>
            <THead><TR><TH>{t.complaint.list.code}</TH><TH>{a.category}</TH><TH>{a.faculty}</TH><TH>{a.status}</TH><TH>{t.complaint.list.privacy}</TH><TH>{a.reviewer}</TH><TH>{a.created}</TH></TR></THead>
            <TBody>
              {data.rows.map((c) => (
                <TR key={c.id}>
                  <TD><Link to={`/admin/murojaatlar/${c.id}`} className="font-medium tabular text-primary hover:underline">{c.tracking_code}</Link></TD>
                  <TD className="max-w-[240px]">{c.complaint_categories ? t.complaint.categories[c.complaint_categories.code as keyof typeof t.complaint.categories] ?? c.complaint_categories.title : '—'}</TD>
                  <TD className="max-w-[200px] text-muted-foreground">{c.faculties?.name ?? '—'}</TD>
                  <TD><StatusBadge status={c.status} /></TD>
                  <TD><Badge variant="outline">{t.complaint.privacyLevels[c.privacy_level]}</Badge></TD>
                  <TD className="text-muted-foreground">{staffName(c.assigned_reviewer_id)}</TD>
                  <TD className="whitespace-nowrap text-muted-foreground">{formatDate(c.created_at)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <div className="flex items-center justify-between border-t p-4 text-sm text-muted-foreground">
            <span>{t.common.total}: {data.count}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t.common.back}</Button>
              <span className="tabular">{f('{a} / {b}', { a: page + 1, b: pages })}</span>
              <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>{t.common.next}</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
