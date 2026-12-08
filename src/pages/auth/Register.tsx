import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Check } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { useReference } from '@/hooks/useData'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { makeSchemas } from '@/lib/validation'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/controls'
import { PasswordStrength } from './PasswordStrength'
import { AuthShell } from './AuthShell'

const STEP_FIELDS = [
  ['first_name', 'last_name', 'patronymic', 'phone', 'email'],
  ['university_id', 'faculty_id', 'direction_id', 'course', 'group_id', 'education_type_id'],
  ['password', 'confirm', 'accept_privacy', 'accept_terms'],
] as const

export default function Register() {
  const { t, f, locale } = useI18n()
  const { session, refresh } = useAuth()
  const navigate = useNavigate()
  const ref = useReference()
  const [step, setStep] = useState(0)
  const [noGroup, setNoGroup] = useState(false)
  const r = t.auth.register

  const schema = useMemo(() => {
    const s = makeSchemas(t)
    return z
      .object({ ...s.personal.shape, ...s.education.shape, password: z.string(), confirm: z.string(), accept_privacy: z.boolean(), accept_terms: z.boolean() })
      .superRefine((d, ctx) => {
        const sec = s.security.safeParse(d)
        if (!sec.success) sec.error.issues.forEach((i) => ctx.addIssue(i))
      })
  }, [t])
  type Values = z.input<typeof schema>

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { first_name: '', last_name: '', patronymic: '', phone: '+998', email: '', university_id: '', faculty_id: '', direction_id: '', course: 0, group_id: '', education_type_id: '', password: '', confirm: '', accept_privacy: false, accept_terms: false },
  })
  const { register, control, watch, setValue, trigger, formState: { errors, isSubmitting } } = form

  useEffect(() => {
    if (ref.universities.length && !form.getValues('university_id')) setValue('university_id', ref.universities[0].id)
  }, [ref.universities, form, setValue])

  const facultyId = watch('faculty_id')
  const directionId = watch('direction_id')
  const course = Number(watch('course'))
  const directions = ref.directions.filter((d) => d.faculty_id === facultyId)
  const groups = ref.groups.filter((g) => g.direction_id === directionId && g.course === course)

  if (session) return <Navigate to="/kabinet" replace />

  const next = async () => {
    const fields = STEP_FIELDS[step] as unknown as (keyof Values)[]
    const ok = await trigger(fields)
    if (!ok) return
    if (step === 1 && directions.length > 0 && !form.getValues('direction_id')) {
      form.setError('direction_id', { message: t.validation.select })
      return
    }
    if (step === 1 && !noGroup && groups.length > 0 && !form.getValues('group_id')) {
      form.setError('group_id', { message: t.validation.select })
      return
    }
    setStep((s) => s + 1)
  }

  const onSubmit = form.handleSubmit(async (raw) => {
    const v = schema.parse(raw)
    try {
      await api.post('/api/auth/register', {
        email: v.email,
        password: v.password,
        data: {
          first_name: v.first_name, last_name: v.last_name, patronymic: v.patronymic || null, phone: v.phone,
          university_id: v.university_id, faculty_id: v.faculty_id, direction_id: v.direction_id || null, course: String(v.course),
          group_id: noGroup ? null : v.group_id || null, education_type_id: v.education_type_id, terms_accepted: true, locale,
        },
      })
    } catch (error) {
      return toast.error(errorMessage(t, error))
    }
    // Email tasdiqlash yo‘q: ro‘yxatdan o‘tgach darhol kabinetga
    await refresh()
    navigate('/kabinet', { replace: true })
  })

  const err = (k: keyof Values) => errors[k]?.message as string | undefined

  return (
    <AuthShell title={r.title} subtitle={r.subtitle} wide>
      <ol className="mb-8 grid grid-cols-3 gap-2" aria-label={r.title}>
        {r.steps.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined}>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <motion.div className="h-full bg-gradient-to-r from-royal to-emerald" initial={false} animate={{ width: i <= step ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
            </div>
            <p className={cn('mt-2 flex items-center gap-1.5 text-xs', i === step ? 'font-medium text-foreground' : 'text-muted-foreground')}>
              {i < step && <Check className="size-3.5 text-emerald" aria-hidden />}{label}
            </p>
          </li>
        ))}
      </ol>

      <form onSubmit={onSubmit} noValidate>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }} className="grid gap-5 sm:grid-cols-2">
            {step === 0 && (
              <>
                <Field id="first_name" label={r.firstName} error={err('first_name')}><Input id="first_name" autoComplete="given-name" aria-invalid={Boolean(errors.first_name)} {...register('first_name')} /></Field>
                <Field id="last_name" label={r.lastName} error={err('last_name')}><Input id="last_name" autoComplete="family-name" aria-invalid={Boolean(errors.last_name)} {...register('last_name')} /></Field>
                <Field id="patronymic" label={r.patronymic} optional={t.common.optional} error={err('patronymic')}><Input id="patronymic" autoComplete="additional-name" {...register('patronymic')} /></Field>
                <Field id="phone" label={r.phone} error={err('phone')} hint="+998 90 123 45 67"><Input id="phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={Boolean(errors.phone)} {...register('phone')} /></Field>
                <Field id="email" label={r.email} error={err('email')} className="sm:col-span-2"><Input id="email" type="email" inputMode="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...register('email')} /></Field>
              </>
            )}
            {step === 1 && (
              <>
                {ref.faculties.length === 0 && !ref.loading && <p className="rounded-md bg-gold-100 p-3 text-sm text-navy sm:col-span-2">{r.noFaculties}</p>}
                <Field id="university_id" label={r.university} error={err('university_id')} className="sm:col-span-2">
                  <Controller control={control} name="university_id" render={({ field }) => (
                    <SimpleSelect id="university_id" value={field.value} onChange={field.onChange} options={ref.universities.map((u) => ({ value: u.id, label: u.name }))} placeholder={t.validation.select} invalid={Boolean(errors.university_id)} />
                  )} />
                </Field>
                <Field id="faculty_id" label={r.faculty} error={err('faculty_id')} className="sm:col-span-2">
                  <Controller control={control} name="faculty_id" render={({ field }) => (
                    <SimpleSelect id="faculty_id" value={field.value} onChange={(v) => { field.onChange(v); setValue('direction_id', ''); setValue('group_id', '') }} options={ref.faculties.map((x) => ({ value: x.id, label: x.name }))} placeholder={t.validation.select} invalid={Boolean(errors.faculty_id)} />
                  )} />
                </Field>
                <Field id="direction_id" label={r.direction} error={err('direction_id')} className="sm:col-span-2">
                  <Controller control={control} name="direction_id" render={({ field }) => (
                    <SimpleSelect id="direction_id" value={field.value} disabled={!facultyId} onChange={(v) => { field.onChange(v); setValue('group_id', '') }} options={directions.map((d) => ({ value: d.id, label: d.direction_code ? `${d.direction_code} — ${d.name}` : d.name }))} placeholder={facultyId ? t.validation.select : r.selectFacultyFirst} invalid={Boolean(errors.direction_id)} />
                  )} />
                </Field>
                <Field id="course" label={r.course} error={err('course')}>
                  <Controller control={control} name="course" render={({ field }) => (
                    <SimpleSelect id="course" value={field.value ? String(field.value) : ''} onChange={(v) => { field.onChange(Number(v)); setValue('group_id', '') }} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: f(r.courseN, { n }) }))} placeholder={t.validation.select} invalid={Boolean(errors.course)} />
                  )} />
                </Field>
                <Field id="education_type_id" label={r.educationForm} error={err('education_type_id')}>
                  <Controller control={control} name="education_type_id" render={({ field }) => (
                    <SimpleSelect id="education_type_id" value={field.value} onChange={field.onChange} options={ref.educationForms.map((e) => ({ value: e.id, label: e.name }))} placeholder={t.validation.select} invalid={Boolean(errors.education_type_id)} />
                  )} />
                </Field>
                <Field id="group_id" label={r.group} error={err('group_id')} className="sm:col-span-2">
                  <Controller control={control} name="group_id" render={({ field }) => (
                    <SimpleSelect id="group_id" value={field.value} disabled={!directionId || !course || noGroup} onChange={field.onChange} options={groups.map((g) => ({ value: g.id, label: g.group_name }))} placeholder={directionId && course ? t.validation.select : r.selectDirectionFirst} invalid={Boolean(errors.group_id)} />
                  )} />
                  <label className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                    <Checkbox checked={noGroup} onCheckedChange={(c) => { setNoGroup(c === true); setValue('group_id', ''); form.clearErrors('group_id') }} /> {r.groupMissing}
                  </label>
                </Field>
              </>
            )}
            {step === 2 && (
              <>
                <Field id="password" label={r.password} error={err('password')} hint={r.passwordHint}>
                  <Input id="password" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.password)} {...register('password')} />
                </Field>
                <Field id="confirm" label={r.confirmPassword} error={err('confirm')}>
                  <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirm)} {...register('confirm')} />
                </Field>
                <div className="sm:col-span-2"><PasswordStrength value={watch('password')} /></div>
                <p className="rounded-md bg-accent px-4 py-3 text-sm text-accent-foreground sm:col-span-2">{r.verifyInfo}</p>
                {(['accept_privacy', 'accept_terms'] as const).map((k) => (
                  <div key={k} className="sm:col-span-2">
                    <label className="flex items-start gap-3 text-sm">
                      <Controller control={control} name={k} render={({ field }) => <Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} aria-invalid={Boolean(errors[k])} className="mt-0.5" />} />
                      <span>
                        {k === 'accept_privacy'
                          ? <Link to="/sahifa/maxfiylik-siyosati" target="_blank" className="text-primary underline-offset-4 hover:underline">{r.acceptPrivacy}</Link>
                          : <Link to="/sahifa/foydalanish-shartlari" target="_blank" className="text-primary underline-offset-4 hover:underline">{r.acceptTerms}</Link>}
                      </span>
                    </label>
                    {errors[k] && <p role="alert" className="ml-8 mt-1 text-xs text-destructive">{errors[k]?.message as string}</p>}
                  </div>
                ))}
              </>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-8 flex items-center justify-between gap-3">
          {step > 0 ? <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)}>{t.common.back}</Button> : <span />}
          {step < 2 ? <Button type="button" onClick={next}>{t.common.next}</Button> : <Button type="submit" loading={isSubmitting}>{r.submit}</Button>}
        </div>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">{r.haveAccount} <Link to="/kirish" className="font-medium text-primary hover:underline">{t.nav.login}</Link></p>
    </AuthShell>
  )
}
