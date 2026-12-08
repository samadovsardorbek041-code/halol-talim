import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Copy, KeyRound, Search, ShieldBan, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { useReference } from '@/hooks/useData'
import { api, rpc } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { formatPhone } from '@/lib/validation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { ConfirmDialog } from '@/components/ui/overlay'
import { Badge, EmptyState, Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'

type U = { user_id: string; first_name: string; last_name: string; patronymic: string | null; email: string; phone: string | null; course: number | null; account_status: 'active' | 'suspended'; created_at: string; faculty: string | null; direction: string | null; group_name: string | null; roles: string[] }

export default function UsersPage() {
  const { t, f, formatDate } = useI18n()
  const { can } = useAuth()
  const ref = useReference()
  const qc = useQueryClient()
  const u = t.admin.users
  const [search, setSearch] = useState('')
  const [applied, setApplied] = useState({ q: '', faculty: '', course: '' })
  const [page, setPage] = useState(0)
  const [target, setTarget] = useState<U | null>(null)
  const [reason, setReason] = useState('')
  const [resetFor, setResetFor] = useState<U | null>(null)
  const [resetUrl, setResetUrl] = useState<string | null>(null)
  const { data, isLoading } = useQuery({
    queryKey: ['admin-users', applied, page],
    queryFn: () => rpc<{ total: number; rows: U[] }>('admin_list_users', { p_search: applied.q || null, p_faculty: applied.faculty || null, p_course: applied.course ? Number(applied.course) : null, p_limit: 50, p_offset: page * 50 }),
  })
  const setStatus = useMutation({
    mutationFn: () => rpc('admin_set_account_status', { p_user_id: target!.user_id, p_status: target!.account_status === 'active' ? 'suspended' : 'active', p_reason: reason }),
    onSuccess: () => { setTarget(null); setReason(''); qc.invalidateQueries({ queryKey: ['admin-users'] }); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const resetLink = useMutation({
    mutationFn: () => api.post<{ url: string }>('/api/admin/reset-link', { user_id: resetFor!.user_id }),
    onSuccess: (r) => setResetUrl(r.url),
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  return (
    <div>
      <PageHeader title={u.title} text={u.auditNote} />
      <Card className="mb-5 grid gap-3 p-4 md:grid-cols-[1fr_220px_160px_auto]">
        <form className="relative" onSubmit={(e) => { e.preventDefault(); setPage(0); setApplied((a) => ({ ...a, q: search })) }}>
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label={u.search} placeholder={u.search} className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </form>
        <SimpleSelect value={applied.faculty} allowNone noneLabel={`${t.auth.register.faculty}: ${t.common.all}`} onChange={(v) => { setPage(0); setApplied((a) => ({ ...a, faculty: v })) }} options={ref.faculties.map((x) => ({ value: x.id, label: x.name }))} placeholder={t.auth.register.faculty} />
        <SimpleSelect value={applied.course} allowNone noneLabel={`${t.auth.register.course}: ${t.common.all}`} onChange={(v) => { setPage(0); setApplied((a) => ({ ...a, course: v })) }} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: f(t.auth.register.courseN, { n }) }))} placeholder={t.auth.register.course} />
        <Button onClick={() => { setPage(0); setApplied((a) => ({ ...a, q: search })) }}>{t.common.search}</Button>
      </Card>
      {isLoading ? <Skeleton className="h-96" /> : !data?.rows.length ? <EmptyState title={t.errors.notFound} /> : (
        <Card className="overflow-hidden">
          <Table>
            <THead><TR><TH>{t.common.name}</TH><TH>{t.auth.register.email}</TH><TH>{t.auth.register.phone}</TH><TH>{t.auth.register.faculty}</TH><TH>{t.auth.register.course}</TH><TH>{u.roles}</TH><TH>{t.common.status}</TH><TH /></TR></THead>
            <TBody>
              {data.rows.map((r) => (
                <TR key={r.user_id}>
                  <TD><span className="font-medium">{r.last_name} {r.first_name}</span><span className="block text-xs text-muted-foreground">{formatDate(r.created_at)}</span></TD>
                  <TD className="text-muted-foreground">{r.email}</TD>
                  <TD className="whitespace-nowrap text-muted-foreground">{r.phone ? formatPhone(r.phone) : '—'}</TD>
                  <TD className="max-w-[220px] text-muted-foreground">{r.faculty ?? '—'}{r.group_name && <span className="block text-xs">{r.group_name}</span>}</TD>
                  <TD>{r.course ?? '—'}</TD>
                  <TD><div className="flex flex-wrap gap-1">{r.roles.map((x) => <Badge key={x} variant={x === 'student' ? 'neutral' : 'default'}>{t.admin.roles[x as keyof typeof t.admin.roles] ?? x}</Badge>)}</div></TD>
                  <TD>{r.account_status === 'active' ? <Badge variant="success">{u.statuses.active}</Badge> : <Badge variant="danger">{u.statuses.suspended}</Badge>}</TD>
                  <TD>{can('users.manage') && (
                    <div className="flex flex-wrap gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setTarget(r)}>{r.account_status === 'active' ? <><ShieldBan aria-hidden />{u.suspend}</> : <><ShieldCheck aria-hidden />{u.activate}</>}</Button>
                      <Button size="sm" variant="ghost" onClick={() => { setResetUrl(null); setResetFor(r) }}><KeyRound aria-hidden />{u.resetLink}</Button>
                    </div>
                  )}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <div className="flex items-center justify-between border-t p-4 text-sm text-muted-foreground">
            <span>{t.common.total}: {data.total}</span>
            <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t.common.back}</Button><Button size="sm" variant="outline" disabled={(page + 1) * 50 >= data.total} onClick={() => setPage((p) => p + 1)}>{t.common.next}</Button></div>
          </div>
        </Card>
      )}
      <ConfirmDialog open={Boolean(target)} onOpenChange={(o) => !o && setTarget(null)} title={target?.account_status === 'active' ? u.suspend : u.activate} confirmLabel={t.common.confirm} cancelLabel={t.common.cancel} destructive={target?.account_status === 'active'} loading={setStatus.isPending} onConfirm={() => setStatus.mutate()}>
        <label className="grid gap-2 text-sm">{u.reason}<Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(resetFor)}
        onOpenChange={(o) => { if (!o) { setResetFor(null); setResetUrl(null) } }}
        title={u.resetLink}
        confirmLabel={resetUrl ? t.common.close : u.resetCreate}
        cancelLabel={t.common.cancel}
        loading={resetLink.isPending}
        onConfirm={() => (resetUrl ? (setResetFor(null), setResetUrl(null)) : resetLink.mutate())}
      >
        <p className="text-sm text-muted-foreground">{resetFor && f(u.resetText, { name: `${resetFor.first_name} ${resetFor.last_name}` })}</p>
        {resetUrl && (
          <div className="mt-4 grid gap-2">
            <div className="flex gap-2">
              <Input readOnly value={resetUrl} aria-label={u.resetLink} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <Button type="button" variant="outline" size="icon" aria-label={t.common.copy} onClick={() => navigator.clipboard.writeText(resetUrl).then(() => toast.success(t.common.copied))}><Copy aria-hidden /></Button>
            </div>
            <p className="text-xs text-muted-foreground">{u.resetHint}</p>
          </div>
        )}
      </ConfirmDialog>
    </div>
  )
}
