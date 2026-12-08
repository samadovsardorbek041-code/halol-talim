import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { passwordMeetsPolicy } from '@/lib/validation'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { PasswordStrength } from './PasswordStrength'
import { AuthShell } from './AuthShell'

/** Administrator bergan bir martalik havola: /parolni-tiklash#token=… (token server jurnallariga tushmaydi) */
function readToken() {
  const m = window.location.hash.match(/token=([A-Za-z0-9_-]{20,100})/)
  return m ? m[1] : null
}

export default function ResetPassword() {
  const { t } = useI18n()
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const [token] = useState(readToken)
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <AuthShell title={t.auth.reset.title}>
      {!token ? (
        <p role="alert" className="text-sm text-destructive">{t.auth.reset.invalid}</p>
      ) : (
        <form className="grid gap-5" onSubmit={async (e) => {
          e.preventDefault()
          if (!passwordMeetsPolicy(pw)) return toast.error(t.validation.passwordWeak)
          if (pw !== confirm) return toast.error(t.validation.passwordMismatch)
          setBusy(true)
          try {
            await api.post('/api/auth/reset', { token, password: pw })
            // Havolani manzil satridan olib tashlash
            window.history.replaceState(null, '', window.location.pathname)
            await refresh()
            toast.success(t.auth.reset.done)
            navigate('/kabinet', { replace: true })
          } catch (err) {
            toast.error(errorMessage(t, err))
          } finally {
            setBusy(false)
          }
        }}>
          <Field id="pw" label={t.auth.register.password} hint={t.auth.register.passwordHint}><Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <PasswordStrength value={pw} />
          <Field id="confirm" label={t.auth.register.confirmPassword}><Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          <Button type="submit" size="lg" loading={busy}>{t.auth.reset.submit}</Button>
        </form>
      )}
    </AuthShell>
  )
}
