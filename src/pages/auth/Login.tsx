import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Eye, EyeOff } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { AuthShell } from './AuthShell'

const LOCK_KEY = 'ht-login-guard'
function readGuard(): { fails: number; until: number } {
  try {
    return JSON.parse(sessionStorage.getItem(LOCK_KEY) ?? '') as { fails: number; until: number }
  } catch {
    return { fails: 0, until: 0 }
  }
}

/** Serverdagi cheklovga (5 xato — 15 daqiqa blok) qo‘shimcha ravishda, brauzerda progressiv kutish */
function useLoginGuard() {
  const [guard, setGuard] = useState(readGuard)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (guard.until <= Date.now()) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [guard.until])
  const save = (g: { fails: number; until: number }) => {
    setGuard(g)
    sessionStorage.setItem(LOCK_KEY, JSON.stringify(g))
  }
  return {
    secondsLeft: Math.max(0, Math.ceil((guard.until - now) / 1000)),
    fail: () => {
      const fails = guard.fails + 1
      save({ fails, until: fails >= 5 ? Date.now() + Math.min(300, 30 * 2 ** (fails - 5)) * 1000 : 0 })
    },
    success: () => save({ fails: 0, until: 0 }),
  }
}

export default function Login() {
  const { t, f } = useI18n()
  const { session, refresh } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')?.startsWith('/') ? params.get('next')! : '/kabinet'
  const guard = useLoginGuard()
  const [show, setShow] = useState(false)

  const schema = z.object({ email: z.string().trim().email(t.validation.email), password: z.string().min(1, t.validation.required) })
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  if (session) return <Navigate to={next} replace />

  const onSubmit = form.handleSubmit(async (v) => {
    if (guard.secondsLeft > 0) return
    try {
      await api.post('/api/auth/login', { email: v.email.trim().toLowerCase(), password: v.password })
    } catch (error) {
      guard.fail()
      toast.error(errorMessage(t, error))
      return
    }
    guard.success()
    await refresh()
    navigate(next, { replace: true })
  })

  const emailForm = (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <Field id="email" label={t.auth.login.email} error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" inputMode="email" aria-invalid={Boolean(form.formState.errors.email)} {...form.register('email')} />
      </Field>
      <Field id="password" label={t.auth.login.password} error={form.formState.errors.password?.message}>
        <div className="relative">
          <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" className="pr-11" aria-invalid={Boolean(form.formState.errors.password)} {...form.register('password')} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground" aria-label={t.auth.login.password} aria-pressed={show}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      <div className="flex justify-end -mt-2"><Link to="/parolni-unutdim" className="text-sm text-primary hover:underline">{t.auth.login.forgot}</Link></div>
      {guard.secondsLeft > 0 && <p role="alert" className="text-sm text-destructive">{f(t.auth.login.locked, { s: guard.secondsLeft })}</p>}
      <Button type="submit" size="lg" loading={form.formState.isSubmitting} disabled={guard.secondsLeft > 0}>{t.auth.login.submit}</Button>
    </form>
  )

  return (
    <AuthShell title={t.auth.login.title} subtitle={t.auth.login.subtitle}>
      {emailForm}
      <p className="mt-8 text-sm text-muted-foreground">{t.auth.login.noAccount} <Link to="/royxatdan-otish" className="font-medium text-primary hover:underline">{t.nav.register}</Link></p>
    </AuthShell>
  )
}
