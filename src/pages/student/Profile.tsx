import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { useReference } from '@/hooks/useData'
import { api, db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { NAME_RE, normalizePhone, passwordMeetsPolicy, PHONE_RE } from '@/lib/validation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { PageHeader } from '@/components/layout/Layouts'
import { PasswordStrength } from '@/pages/auth/PasswordStrength'

export default function Profile() {
  const { t, f } = useI18n()
  const { profile, session, refresh } = useAuth()
  const ref = useReference()
  const qc = useQueryClient()
  const r = t.auth.register
  const [v, setV] = useState({ first_name: '', last_name: '', patronymic: '', phone: '', faculty_id: '', direction_id: '', course: '', group_id: '', education_type_id: '' })
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [emailPw, setEmailPw] = useState('')
  const [currentPw, setCurrentPw] = useState('')

  useEffect(() => {
    if (!profile) return
    setV({
      first_name: profile.first_name, last_name: profile.last_name, patronymic: profile.patronymic ?? '', phone: profile.phone ?? '',
      faculty_id: profile.faculty_id ?? '', direction_id: profile.direction_id ?? '', course: profile.course ? String(profile.course) : '',
      group_id: profile.group_id ?? '', education_type_id: profile.education_type_id ?? '',
    })
    setEmail(profile.email)
  }, [profile])

  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }))
  const directions = ref.directions.filter((d) => d.faculty_id === v.faculty_id)
  const groups = ref.groups.filter((g) => g.direction_id === v.direction_id && String(g.course) === v.course)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!NAME_RE.test(v.first_name.trim()) || !NAME_RE.test(v.last_name.trim())) return toast.error(t.validation.name)
    const phone = v.phone ? normalizePhone(v.phone) : ''
    if (phone && !PHONE_RE.test(phone)) return toast.error(t.validation.phone)
    setBusy(true)
    const { error } = await db.from('profiles').update({
      first_name: v.first_name.trim(), last_name: v.last_name.trim(), patronymic: v.patronymic.trim() || null, phone: phone || null,
      faculty_id: v.faculty_id || null, direction_id: v.direction_id || null, course: v.course ? Number(v.course) : null,
      group_id: v.group_id || null, education_type_id: v.education_type_id || null,
    }).eq('auth_user_id', session!.user.id)
    setBusy(false)
    if (error) return toast.error(errorMessage(t, error))
    qc.invalidateQueries({ queryKey: ['profile'] })
    toast.success(t.common.saved)
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title={t.student.profile.title} />
      <form onSubmit={save} className="grid gap-5">
        <Card className="grid gap-5 p-6 sm:grid-cols-2">
          <h2 className="text-lg font-semibold sm:col-span-2">{t.student.profile.personal}</h2>
          <Field id="fn" label={r.firstName}><Input id="fn" value={v.first_name} onChange={(e) => set('first_name', e.target.value)} autoComplete="given-name" /></Field>
          <Field id="ln" label={r.lastName}><Input id="ln" value={v.last_name} onChange={(e) => set('last_name', e.target.value)} autoComplete="family-name" /></Field>
          <Field id="pt" label={r.patronymic} optional={t.common.optional}><Input id="pt" value={v.patronymic} onChange={(e) => set('patronymic', e.target.value)} /></Field>
          <Field id="ph" label={r.phone}><Input id="ph" type="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" /></Field>
        </Card>
        <Card className="grid gap-5 p-6 sm:grid-cols-2">
          <h2 className="text-lg font-semibold sm:col-span-2">{t.student.profile.education}</h2>
          <Field id="fac" label={r.faculty} className="sm:col-span-2"><SimpleSelect id="fac" value={v.faculty_id} onChange={(x) => setV((s) => ({ ...s, faculty_id: x, direction_id: '', group_id: '' }))} options={ref.faculties.map((x) => ({ value: x.id, label: x.name }))} placeholder={t.validation.select} /></Field>
          <Field id="dir" label={r.direction} className="sm:col-span-2"><SimpleSelect id="dir" value={v.direction_id} disabled={!v.faculty_id} onChange={(x) => setV((s) => ({ ...s, direction_id: x, group_id: '' }))} options={directions.map((x) => ({ value: x.id, label: x.name }))} placeholder={t.validation.select} /></Field>
          <Field id="crs" label={r.course}><SimpleSelect id="crs" value={v.course} onChange={(x) => setV((s) => ({ ...s, course: x, group_id: '' }))} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: f(r.courseN, { n }) }))} placeholder={t.validation.select} /></Field>
          <Field id="edu" label={r.educationForm}><SimpleSelect id="edu" value={v.education_type_id} onChange={(x) => set('education_type_id', x)} options={ref.educationForms.map((x) => ({ value: x.id, label: x.name }))} placeholder={t.validation.select} /></Field>
          <Field id="grp" label={r.group} optional={t.common.optional} className="sm:col-span-2"><SimpleSelect id="grp" value={v.group_id} allowNone noneLabel={r.groupMissing} disabled={!groups.length} onChange={(x) => set('group_id', x)} options={groups.map((x) => ({ value: x.id, label: x.group_name }))} placeholder={r.groupMissing} /></Field>
        </Card>
        <div><Button type="submit" loading={busy}>{t.common.save}</Button></div>
      </form>

      <Card className="mt-8 grid gap-4 p-6">
        <h2 className="text-lg font-semibold">{t.student.profile.changeEmail}</h2>
        <p className="text-sm text-muted-foreground">{t.student.profile.emailNote}</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field id="new-email" label={r.email}><Input id="new-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field id="email-pw" label={t.student.profile.currentPassword}><Input id="email-pw" type="password" autoComplete="current-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} /></Field>
          <Button variant="outline" onClick={async () => {
            try {
              await api.post('/api/auth/email', { email: email.trim(), password: emailPw })
              setEmailPw('')
              await qc.invalidateQueries({ queryKey: ['profile'] })
              await refresh()
              toast.success(t.student.profile.emailChangeSent)
            } catch (e) {
              toast.error(errorMessage(t, e))
            }
          }}>{t.common.save}</Button>
        </div>
      </Card>
      <Card className="mt-5 grid gap-4 p-6">
        <h2 className="text-lg font-semibold">{t.student.profile.changePassword}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="cur-pw" label={t.student.profile.currentPassword}><Input id="cur-pw" type="password" autoComplete="current-password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} /></Field>
          <Field id="new-pw" label={t.student.profile.newPassword} hint={r.passwordHint}><Input id="new-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        </div>
        <PasswordStrength value={pw} />
        <div><Button variant="outline" onClick={async () => {
          if (!passwordMeetsPolicy(pw)) return toast.error(t.validation.passwordWeak)
          try {
            await api.post('/api/auth/password', { current_password: currentPw, password: pw })
            setPw('')
            setCurrentPw('')
            toast.success(t.auth.reset.done)
          } catch (e) {
            toast.error(errorMessage(t, e))
          }
        }}>{t.common.save}</Button></div>
      </Card>
    </div>
  )
}
