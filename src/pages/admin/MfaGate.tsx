import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { KeyRound, ShieldAlert } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import QRCode from 'qrcode'
import { api, AppError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PageLoader } from '@/components/layout/Layouts'
import { BrandMark } from '@/components/layout/Brand'

/** Xodimlar uchun majburiy ikki bosqichli autentifikatsiya (TOTP). Server ham AAL2 ni tekshiradi. */
export function MfaGate({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const { access, isStaff, loading, refresh, session } = useAuth()
  const m = t.admin.mfa
  const [factorId, setFactorId] = useState<string | null>(null)
  const [enroll, setEnroll] = useState<{ qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const needMfa = Boolean(access && isStaff && access.mfa_required && access.aal !== 'aal2')

  useEffect(() => {
    if (!needMfa || !session) return
    let cancelled = false
    ;(async () => {
      const verified = session.factors.find((f) => f.status === 'verified')
      if (verified) return setFactorId(verified.id)
      try {
        const res = await api.post<{ id: string; secret: string; uri: string }>('/api/auth/mfa/enroll')
        const qr = await QRCode.toDataURL(res.uri, { margin: 1, width: 384, errorCorrectionLevel: 'M' })
        if (cancelled) return
        setFactorId(res.id)
        setEnroll({ qr, secret: res.secret })
      } catch (e) {
        if (!cancelled) toast.error(errorMessage(t, e))
      }
    })()
    return () => {
      cancelled = true
    }
    // Sessiya obyekti har yangilanishda qayta ro‘yxatdan o‘tkazmaslik uchun faqat foydalanuvchi ID siga bog‘lanadi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needMfa, session?.user.id])

  if (loading) return <PageLoader />
  if (!isStaff) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <Card className="max-w-md p-8 text-center">
          <ShieldAlert className="mx-auto size-10 text-destructive" aria-hidden />
          <p className="mt-4 font-medium">{m.noAccess}</p>
          <Button asChild className="mt-6"><Link to="/kabinet">{t.nav.dashboard}</Link></Button>
        </Card>
      </div>
    )
  }
  if (!needMfa) return <>{children}</>

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!factorId) return
    setBusy(true)
    try {
      await api.post('/api/auth/mfa/verify', { factor_id: factorId, code: code.trim() })
      setCode('')
      await refresh()
    } catch (err) {
      toast.error(err instanceof AppError && err.code === 'TOO_MANY_ATTEMPTS' ? t.errors.tooManyRequests : m.invalid)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-navy p-6">
      <Card className="w-full max-w-md p-8">
        <div className="flex items-center gap-3"><BrandMark className="size-10" /><KeyRound className="size-5 text-primary" aria-hidden /></div>
        <h1 className="mt-6 text-2xl">{enroll ? m.enrollTitle : m.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{enroll ? m.enrollText : m.text}</p>
        {enroll && (
          <div className="mt-6 grid place-items-center gap-3 rounded-xl border bg-white p-4">
            <img src={enroll.qr} alt="TOTP QR" className="size-48" />
            <p className="text-center text-xs text-navy/70">{m.secret}: <code className="break-all font-semibold text-navy">{enroll.secret}</code></p>
          </div>
        )}
        <form onSubmit={verify} className="mt-6 grid gap-3">
          <label className="text-sm font-medium" htmlFor="totp">{m.code}</label>
          <Input id="totp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-2xl tracking-[0.5em] tabular" autoFocus />
          <Button type="submit" loading={busy} disabled={code.length !== 6 || !factorId}>{m.verify}</Button>
        </form>
      </Card>
    </div>
  )
}
