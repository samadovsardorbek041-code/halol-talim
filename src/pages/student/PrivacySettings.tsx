import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Download, LogOut, ShieldCheck, Trash2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { api, rpc } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { downloadBlob } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/overlay'
import { PageHeader } from '@/components/layout/Layouts'

export default function PrivacySettings() {
  const { t } = useI18n()
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const p = t.privacySettings
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')

  return (
    <div className="max-w-3xl">
      <PageHeader title={p.title} />
      <div className="grid gap-5">
        <Card className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5 text-emerald" aria-hidden />{p.whatWeStore}</h2>
          <ul className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
            <li>· {t.auth.register.steps[0]}: {t.auth.register.firstName}, {t.auth.register.lastName}, {t.auth.register.phone}, {t.auth.register.email}</li>
            <li>· {t.auth.register.steps[1]}: {t.auth.register.faculty}, {t.auth.register.direction}, {t.auth.register.course}, {t.auth.register.group}</li>
            <li>· {t.auth.register.noPassport}</li>
          </ul>
          <Button asChild variant="link" className="mt-3"><Link to="/sahifa/maxfiylik-siyosati">{p.policyLink}</Link></Button>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-semibold">{p.exportTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{p.exportText}</p>
          <Button className="mt-4" variant="outline" loading={busy === 'export'} onClick={async () => {
            setBusy('export')
            try {
              const data = await rpc<unknown>('export_my_data')
              downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `halol-talim-malumotlarim-${new Date().toISOString().slice(0, 10)}.json`)
            } catch (e) { toast.error(errorMessage(t, e)) } finally { setBusy(null) }
          }}><Download aria-hidden />{p.exportButton}</Button>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-semibold">{p.sessionsTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{p.sessionsText}</p>
          <Button className="mt-4" variant="outline" loading={busy === 'sessions'} onClick={async () => { setBusy('sessions'); await signOut('global'); navigate('/kirish') }}><LogOut aria-hidden />{p.sessionsButton}</Button>
        </Card>
        <Card className="border-destructive/30 p-6">
          <h2 className="text-lg font-semibold text-destructive">{p.deleteTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{p.deleteText}</p>
          <Button className="mt-4" variant="destructive" onClick={() => setOpen(true)}><Trash2 aria-hidden />{p.deleteButton}</Button>
        </Card>
      </div>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={p.deleteTitle} description={p.deleteText} confirmLabel={p.deleteButton} cancelLabel={t.common.cancel} destructive loading={busy === 'delete'}
        onConfirm={async () => {
          if (confirm !== 'DELETE') return toast.error(t.errors.CONFIRMATION_REQUIRED)
          setBusy('delete')
          try {
            await api.post('/api/account/delete', { confirm })
            await signOut()
            toast.success(p.deleted)
            navigate('/')
          } catch (e) { toast.error(errorMessage(t, e)) } finally { setBusy(null) }
        }}>
        <label className="grid gap-2 text-sm">{p.deleteConfirm}<Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></label>
      </ConfirmDialog>
    </div>
  )
}
