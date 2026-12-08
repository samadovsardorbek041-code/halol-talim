import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { useI18n } from '@/i18n'
import { db } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'
import { useStaff } from './shared'

type Log = { id: number; actor_id: string | null; action: string; entity_type: string; entity_id: string | null; reason: string | null; metadata: Record<string, unknown>; created_at: string }
const PAGE = 50

export default function Audit() {
  const { t, formatDate } = useI18n()
  const a = t.admin.audit
  const staff = useStaff()
  const [filter, setFilter] = useState({ action: '', entity: '', from: '', to: '' })
  const [page, setPage] = useState(0)
  const { data, isLoading } = useQuery({
    queryKey: ['audit', filter, page],
    queryFn: async () => {
      let q = db.from('audit_logs').select('*', { count: 'exact' })
      if (filter.action) q = q.ilike('action', `%${filter.action}%`)
      if (filter.entity) q = q.ilike('entity_type', `%${filter.entity}%`)
      if (filter.from) q = q.gte('created_at', filter.from)
      if (filter.to) q = q.lte('created_at', `${filter.to}T23:59:59`)
      const { data, error, count } = await q.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) throw error
      return { rows: data as Log[], count: count ?? 0 }
    },
  })
  const actor = (id: string | null) => (id ? staff.data?.find((s) => s.user_id === id)?.name ?? `${id.slice(0, 8)}…` : a.system)
  const set = (k: keyof typeof filter, v: string) => { setPage(0); setFilter((f) => ({ ...f, [k]: v })) }
  return (
    <div>
      <PageHeader title={a.title} text={a.immutable} icon={Lock} />
      <Card className="mb-5 grid gap-3 p-4 sm:grid-cols-4">
        <Input aria-label={a.action} placeholder={a.action} value={filter.action} onChange={(e) => set('action', e.target.value)} />
        <Input aria-label={a.entity} placeholder={a.entity} value={filter.entity} onChange={(e) => set('entity', e.target.value)} />
        <Input type="date" aria-label={t.common.from} value={filter.from} onChange={(e) => set('from', e.target.value)} />
        <Input type="date" aria-label={t.common.to} value={filter.to} onChange={(e) => set('to', e.target.value)} />
      </Card>
      {isLoading ? <Skeleton className="h-96" /> : (
        <Card className="overflow-hidden">
          <Table>
            <THead><TR><TH>{t.common.date}</TH><TH>{a.actor}</TH><TH>{a.action}</TH><TH>{a.entity}</TH><TH>{a.reason}</TH></TR></THead>
            <TBody>
              {(data?.rows ?? []).map((r) => (
                <TR key={r.id}>
                  <TD className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(r.created_at, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</TD>
                  <TD>{actor(r.actor_id)}</TD>
                  <TD><code className="text-xs">{r.action}</code></TD>
                  <TD className="text-xs text-muted-foreground">{r.entity_type}{r.entity_id ? ` · ${r.entity_id.slice(0, 12)}` : ''}</TD>
                  <TD className="max-w-[320px] text-xs">{r.reason ?? (Object.keys(r.metadata ?? {}).length ? <code className="break-all text-muted-foreground">{JSON.stringify(r.metadata).slice(0, 140)}</code> : '—')}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <div className="flex items-center justify-between border-t p-4 text-sm text-muted-foreground">
            <span>{t.common.total}: {data?.count ?? 0}</span>
            <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t.common.back}</Button><Button size="sm" variant="outline" disabled={(page + 1) * PAGE >= (data?.count ?? 0)} onClick={() => setPage((p) => p + 1)}>{t.common.next}</Button></div>
          </div>
        </Card>
      )}
    </div>
  )
}
