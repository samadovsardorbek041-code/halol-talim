import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useI18n } from '@/i18n'
import { db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/controls'
import { Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'
import { ImageUpload } from './shared'

type S = Record<string, unknown>

export default function SettingsPage() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const s = t.admin.settings
  const { data, isLoading } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => Object.fromEntries((((await db.from('platform_settings').select('setting_key, setting_value')).data ?? []) as { setting_key: string; setting_value: unknown }[]).map((r) => [r.setting_key, r.setting_value])) as S,
  })
  const [v, setV] = useState<S>({})
  useEffect(() => { if (data) setV(data) }, [data])
  const save = useMutation({
    mutationFn: async (keys: string[]) => {
      for (const k of keys) {
        const { error } = await db.from('platform_settings').update({ setting_value: v[k] ?? null }).eq('setting_key', k)
        if (error) throw error
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-settings'] }); qc.invalidateQueries({ queryKey: ['public-settings'] }); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  if (isLoading) return <Skeleton className="h-96" />
  const num = (k: string, label: string, min = 1, max = 100000) => (
    <Field id={k} label={label}><Input id={k} type="number" min={min} max={max} value={String(v[k] ?? '')} onChange={(e) => setV((x) => ({ ...x, [k]: Number(e.target.value) }))} /></Field>
  )
  const str = (k: string, label: string, type = 'text') => (
    <Field id={k} label={label}><Input id={k} type={type} value={typeof v[k] === 'string' ? String(v[k]) : ''} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value || null }))} /></Field>
  )
  const logo = (k: string, label: string) => (
    <Field id={k} label={label}><ImageUpload bucket="branding" prefix="logos" label={s.upload} value={typeof v[k] === 'string' ? String(v[k]) : null} onChange={(url) => setV((x) => ({ ...x, [k]: url }))} /></Field>
  )
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title={s.title} />
      <Card className="grid gap-5 p-6">
        <h2 className="text-lg font-semibold">{s.logos}</h2>
        <p className="-mt-3 text-sm text-muted-foreground">{s.logosNote}</p>
        {logo('logo_platform_url', s.logoPlatform)}
        {logo('logo_youth_union_url', s.logoYouth)}
        {logo('logo_university_url', s.logoUniversity)}
        <div><Button onClick={() => save.mutate(['logo_platform_url', 'logo_youth_union_url', 'logo_university_url'])} loading={save.isPending}>{t.common.save}</Button></div>
      </Card>
      <Card className="grid gap-5 p-6">
        <h2 className="text-lg font-semibold">{s.privacy}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {num('min_group_size', s.minGroup, 3, 50)}
          {num('complaint_daily_limit', s.dailyLimit, 1, 50)}
          {num('complaint_retention_days', s.retention, 30, 3650)}
          {num('max_attachments', s.maxAttachments, 1, 20)}
        </div>
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.require_admin_mfa !== false} onCheckedChange={(c) => setV((x) => ({ ...x, require_admin_mfa: c }))} />{s.mfa}</label>
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.ai_assistant_enabled !== false} onCheckedChange={(c) => setV((x) => ({ ...x, ai_assistant_enabled: c }))} />{s.ai}</label>
        <div><Button onClick={() => save.mutate(['min_group_size', 'complaint_daily_limit', 'complaint_retention_days', 'max_attachments', 'require_admin_mfa', 'ai_assistant_enabled'])} loading={save.isPending}>{t.common.save}</Button></div>
      </Card>
      <Card className="grid gap-5 p-6">
        <h2 className="text-lg font-semibold">{s.contact}</h2>
        {str('contact_email', t.legal.contactEmail, 'email')}
        {str('contact_phone', t.legal.contactPhone, 'tel')}
        {str('contact_address', t.legal.contactAddress)}
        <div><Button onClick={() => save.mutate(['contact_email', 'contact_phone', 'contact_address'])} loading={save.isPending}>{t.common.save}</Button></div>
      </Card>
    </div>
  )
}
