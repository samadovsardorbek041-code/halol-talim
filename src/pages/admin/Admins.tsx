import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Search, ShieldPlus, X } from 'lucide-react'
import { useI18n } from '@/i18n'
import { rpc, db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/controls'
import { Badge, Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'
import { useStaff } from './shared'

const ROLES = ['youth_coordinator', 'case_reviewer', 'privacy_officer', 'university_admin', 'super_admin'] as const

export default function Admins() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const a = t.admin.admins
  const staff = useStaff()
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ user_id: string; first_name: string; last_name: string; email: string; roles: string[] }[]>([])
  const [role, setRole] = useState<Record<string, string>>({})
  const matrix = useQuery({
    queryKey: ['role-matrix'],
    queryFn: async () => {
      const [r, p, rp] = await Promise.all([db.from('roles').select('*'), db.from('permissions').select('*').order('permission_name'), db.from('role_permissions').select('*')])
      return { roles: (r.data ?? []) as { id: string; name: string }[], perms: (p.data ?? []) as { id: string; permission_name: string; description: string }[], links: new Set((rp.data ?? []).map((x: { role_id: string; permission_id: string }) => `${x.role_id}:${x.permission_id}`)) }
    },
  })
  const setUserRole = useMutation({
    mutationFn: ({ user, r, grant }: { user: string; r: string; grant: boolean }) => rpc('admin_set_user_role', { p_user_id: user, p_role: r, p_grant: grant }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['staff'] }); setFound([]); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const togglePerm = useMutation({
    mutationFn: async ({ roleId, permId, on }: { roleId: string; permId: string; on: boolean }) => {
      const res = on ? await db.from('role_permissions').insert({ role_id: roleId, permission_id: permId }) : await db.from('role_permissions').delete().eq('role_id', roleId).eq('permission_id', permId)
      if (res.error) throw res.error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['role-matrix'] }),
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  const roleLabel = (r: string) => t.admin.roles[r as keyof typeof t.admin.roles] ?? r

  return (
    <div className="grid gap-6">
      <PageHeader title={a.title} text={a.mfaNote} />
      <Card className="p-6">
        <h2 className="text-lg font-semibold">{a.grant}</h2>
        <form className="mt-4 flex gap-2" onSubmit={async (e) => {
          e.preventDefault()
          try {
            const r = await rpc<{ rows: typeof found }>('admin_list_users', { p_search: q, p_faculty: null, p_course: null, p_limit: 10, p_offset: 0 })
            setFound(r.rows)
          } catch (err) { toast.error(errorMessage(t, err)) }
        }}>
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><Input aria-label={a.find} placeholder={a.find} className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Button type="submit">{t.common.search}</Button>
        </form>
        {found.length > 0 && (
          <ul className="mt-4 divide-y rounded-lg border">
            {found.map((u) => (
              <li key={u.user_id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="flex-1"><span className="font-medium">{u.last_name} {u.first_name}</span> <span className="text-sm text-muted-foreground">{u.email}</span></span>
                <SimpleSelect className="h-9 w-60" value={role[u.user_id]} onChange={(v) => setRole((s) => ({ ...s, [u.user_id]: v }))} options={ROLES.map((r) => ({ value: r, label: roleLabel(r) }))} placeholder={a.grant} />
                <Button size="sm" disabled={!role[u.user_id]} onClick={() => setUserRole.mutate({ user: u.user_id, r: role[u.user_id], grant: true })}><ShieldPlus aria-hidden />{a.grant}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="overflow-hidden">
        <h2 className="p-5 text-lg font-semibold">{a.staffList}</h2>
        {staff.isLoading ? <Skeleton className="m-5 h-40" /> : (
          <Table>
            <THead><TR><TH>{t.common.name}</TH><TH>{t.auth.register.email}</TH><TH>{t.admin.users.roles}</TH></TR></THead>
            <TBody>
              {(staff.data ?? []).map((s) => (
                <TR key={s.user_id}>
                  <TD className="font-medium">{s.name}</TD>
                  <TD className="text-muted-foreground">{s.email}</TD>
                  <TD><div className="flex flex-wrap gap-1.5">{s.roles.map((r) => (
                    <Badge key={r}>{roleLabel(r)}<button aria-label={`${a.revoke}: ${roleLabel(r)}`} onClick={() => setUserRole.mutate({ user: s.user_id, r, grant: false })} className="ml-0.5 rounded-full hover:text-destructive"><X /></button></Badge>
                  ))}</div></TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <h2 className="p-5 text-lg font-semibold">{a.permissions}</h2>
        {matrix.data && (
          <Table>
            <THead><TR><TH>{a.permissions}</TH>{ROLES.map((r) => <TH key={r} className="text-center">{roleLabel(r)}</TH>)}</TR></THead>
            <TBody>
              {matrix.data.perms.map((p) => (
                <TR key={p.id}>
                  <TD><code className="text-xs">{p.permission_name}</code><span className="block text-xs text-muted-foreground">{p.description}</span></TD>
                  {ROLES.map((r) => {
                    const role = matrix.data!.roles.find((x) => x.name === r)
                    if (!role) return <TD key={r} />
                    const on = matrix.data!.links.has(`${role.id}:${p.id}`)
                    return <TD key={r} className="text-center"><Checkbox aria-label={`${roleLabel(r)}: ${p.permission_name}`} checked={on} onCheckedChange={(v) => togglePerm.mutate({ roleId: role.id, permId: p.id, on: v === true })} /></TD>
                  })}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
