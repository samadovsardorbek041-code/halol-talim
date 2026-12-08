import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Check, Copy, FileAudio, FileText, FileVideo, ImageIcon, Info, Pencil, ShieldCheck, UploadCloud, X } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { useReference } from '@/hooks/useData'
import { rpc } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { ACCEPT_ATTR, detectType, EVIDENCE_TYPES, uploadEvidence, validateEvidence } from '@/lib/files'
import { cn, formatBytes } from '@/lib/utils'
import type { Occurrence, PrivacyLevel, SourceType } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Progress, RadioGroup, RadioGroupItem, Switch } from '@/components/ui/controls'
import { CategoryIcon } from '@/components/complaints/parts'
import { SuccessCheck } from '@/components/motion'

type Draft = {
  category_id: string
  faculty_id: string
  direction_id: string
  subject: string
  incident_date: string
  incident_location: string
  occurrence: Occurrence
  information_source_type: SourceType | ''
  description: string
  privacy_level: PrivacyLevel | ''
}
const EMPTY: Draft = { category_id: '', faculty_id: '', direction_id: '', subject: '', incident_date: '', incident_location: '', occurrence: 'unknown', information_source_type: '', description: '', privacy_level: '' }

type Pending = { id: string; file: File; progress: number; error?: string; done?: boolean }

const kindIcon = { image: ImageIcon, doc: FileText, audio: FileAudio, video: FileVideo }

function useDraft(uid: string | undefined) {
  const key = uid ? `ht-complaint-draft-${uid}` : null
  const [draft, setDraft] = useState<Draft>(() => {
    if (!key) return EMPTY
    try {
      const saved = localStorage.getItem(key)
      return saved ? { ...EMPTY, ...JSON.parse(saved) } : EMPTY
    } catch {
      return EMPTY
    }
  })
  const restored = useRef(draft !== EMPTY && Boolean(draft.description || draft.category_id))
  const [savedAt, setSavedAt] = useState<number | null>(null)
  useEffect(() => {
    if (!key) return
    const id = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(draft))
        setSavedAt(Date.now())
      } catch {
        /* xotira to‘lgan */
      }
    }, 600)
    return () => clearTimeout(id)
  }, [draft, key])
  const clear = () => key && localStorage.removeItem(key)
  return { draft, setDraft, savedAt, clear, restored: restored.current }
}

export default function NewComplaint() {
  const { t, f, formatDate } = useI18n()
  const { session } = useAuth()
  const ref = useReference()
  const qc = useQueryClient()
  const c = t.complaint
  const { draft, setDraft, savedAt, clear, restored } = useDraft(session?.user.id)
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [files, setFiles] = useState<Pending[]>([])
  const [stripExif, setStripExif] = useState(true)
  const [dragOver, setDragOver] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{ id: string; tracking_code: string; failed: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (restored) toast.info(c.draftRestored)
  }, [restored, c.draftRestored])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }))
    setErrors((e) => ({ ...e, [k]: '' }))
  }
  const directions = ref.directions.filter((d) => d.faculty_id === draft.faculty_id)
  const category = ref.categories.find((x) => x.id === draft.category_id)
  const today = new Date().toISOString().slice(0, 10)

  const validate = (s: number) => {
    const e: Record<string, string> = {}
    if (s === 0 && !draft.category_id) e.category_id = t.validation.select
    if (s === 1) {
      if (!draft.information_source_type) e.information_source_type = t.validation.select
      const len = draft.description.trim().length
      if (len < 30) e.description = f(t.validation.min, { n: 30 })
      if (len > 5000) e.description = f(t.validation.max, { n: 5000 })
      if (draft.incident_date && draft.incident_date > today) e.incident_date = t.validation.futureDate
    }
    if (s === 3 && !draft.privacy_level) e.privacy_level = t.validation.select
    setErrors(e)
    return Object.keys(e).length === 0
  }
  const go = (s: number) => {
    if (s > step) {
      for (let i = step; i < s; i++) if (!validate(i)) return setStep(i)
    }
    setStep(s)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const addFiles = (list: FileList | File[]) => {
    const next: Pending[] = []
    for (const file of Array.from(list)) {
      const err = validateEvidence(file)
      if (err) {
        toast.error(`${file.name}: ${t.errors[err]}`)
        continue
      }
      next.push({ id: crypto.randomUUID(), file, progress: 0 })
    }
    setFiles((prev) => [...prev, ...next].slice(0, 10))
  }

  const submit = async () => {
    for (const s of [0, 1, 3]) if (!validate(s)) return setStep(s)
    setSubmitting(true)
    try {
      const res = await rpc<{ id: string; tracking_code: string }>('submit_complaint', {
        p_payload: {
          ...draft,
          faculty_id: draft.faculty_id || null,
          direction_id: draft.direction_id || null,
          incident_date: draft.incident_date || null,
          description: draft.description.trim(),
        },
      })
      let failed = 0
      for (const p of files) {
        try {
          await uploadEvidence(res.id, p.file, {
            stripExif,
            onProgress: (progress) => setFiles((all) => all.map((x) => (x.id === p.id ? { ...x, progress } : x))),
          })
          setFiles((all) => all.map((x) => (x.id === p.id ? { ...x, progress: 100, done: true } : x)))
        } catch (e) {
          failed++
          setFiles((all) => all.map((x) => (x.id === p.id ? { ...x, error: errorMessage(t, e) } : x)))
        }
      }
      clear()
      qc.invalidateQueries({ queryKey: ['my-complaints'] })
      qc.invalidateQueries({ queryKey: ['my-dashboard'] })
      setResult({ ...res, failed })
    } catch (e) {
      toast.error(errorMessage(t, e))
    } finally {
      setSubmitting(false)
    }
  }

  const docWarning = useMemo(() => files.some((p) => EVIDENCE_TYPES[detectType(p.file) ?? '']?.kind === 'doc'), [files])

  if (result) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center" role="status">
        <div className="flex justify-center"><SuccessCheck /></div>
        <h1 className="mt-6 text-2xl">{c.successTitle}</h1>
        <p className="mt-3 text-muted-foreground">{c.successText}</p>
        <div className="mt-6 rounded-xl border bg-muted/50 p-5">
          <p className="text-xs text-muted-foreground">{c.trackingCode}</p>
          <div className="mt-1 flex items-center justify-center gap-2">
            <span className="text-2xl font-semibold tracking-wider tabular">{result.tracking_code}</span>
            <Button variant="ghost" size="icon-sm" aria-label={t.common.copy} onClick={() => navigator.clipboard.writeText(result.tracking_code).then(() => toast.success(t.common.copied))}><Copy aria-hidden /></Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{c.trackingNote}</p>
        </div>
        {result.failed > 0 && <p className="mt-4 text-sm text-destructive">{f(c.uploadFailed, { n: result.failed })}</p>}
        <Button asChild className="mt-6"><Link to={`/kabinet/murojaatlar/${result.id}`}>{c.goToComplaint}</Link></Button>
      </Card>
    )
  }

  const stepView = [
    // 1. Toifa ---------------------------------------------------------------
    <div key="cat">
      <h2 className="text-xl">{c.categoryTitle}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{c.categoryHint}</p>
      <div role="radiogroup" aria-label={c.categoryTitle} className="mt-5 grid gap-3 sm:grid-cols-2">
        {ref.categories.map((cat) => {
          const on = draft.category_id === cat.id
          return (
            <button key={cat.id} type="button" role="radio" aria-checked={on} onClick={() => set('category_id', cat.id)}
              className={cn('flex items-start gap-3 rounded-lg border p-4 text-left transition-[border-color,background-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', on ? 'border-primary bg-accent shadow-glow' : 'bg-surface hover:border-primary/40')}>
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-md', on ? 'bg-primary text-white' : 'bg-muted text-primary')}><CategoryIcon name={cat.icon} className="size-5" /></span>
              <span>
                <span className="block font-medium leading-snug">{c.categories[cat.code as keyof typeof c.categories] ?? cat.title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{c.categoryHints[cat.code as keyof typeof c.categoryHints] ?? cat.description}</span>
              </span>
            </button>
          )
        })}
      </div>
      {errors.category_id && <p role="alert" className="mt-3 text-sm text-destructive">{errors.category_id}</p>}
    </div>,

    // 2. Holat --------------------------------------------------------------
    <div key="details" className="grid gap-5 sm:grid-cols-2">
      <h2 className="text-xl sm:col-span-2">{c.detailsTitle}</h2>
      <Field id="faculty" label={c.faculty} optional={t.common.optional}>
        <SimpleSelect id="faculty" value={draft.faculty_id} allowNone noneLabel={c.facultyUnknown} onChange={(v) => { set('faculty_id', v); set('direction_id', '') }} options={ref.faculties.map((x) => ({ value: x.id, label: x.name }))} placeholder={c.facultyUnknown} />
      </Field>
      <Field id="direction" label={c.direction} optional={t.common.optional}>
        <SimpleSelect id="direction" value={draft.direction_id} allowNone noneLabel={c.facultyUnknown} disabled={!draft.faculty_id} onChange={(v) => set('direction_id', v)} options={directions.map((d) => ({ value: d.id, label: d.name }))} placeholder={c.facultyUnknown} />
      </Field>
      <Field id="subject" label={c.subject} optional={t.common.optional}>
        <Input id="subject" maxLength={200} value={draft.subject} onChange={(e) => set('subject', e.target.value)} />
      </Field>
      <Field id="incident_date" label={c.incidentDate} optional={t.common.optional} error={errors.incident_date}>
        <Input id="incident_date" type="date" max={today} min="2000-01-01" value={draft.incident_date} onChange={(e) => set('incident_date', e.target.value)} aria-invalid={Boolean(errors.incident_date)} />
      </Field>
      <Field id="location" label={c.location} optional={t.common.optional} className="sm:col-span-2">
        <Input id="location" maxLength={300} placeholder={c.locationPlaceholder} value={draft.incident_location} onChange={(e) => set('incident_location', e.target.value)} />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">{c.occurrence}</legend>
        <RadioGroup value={draft.occurrence} onValueChange={(v) => set('occurrence', v as Occurrence)} className="mt-3 flex flex-wrap gap-4">
          {(['once', 'repeated', 'unknown'] as const).map((o) => (
            <label key={o} className="flex items-center gap-2 text-sm"><RadioGroupItem value={o} />{c.occurrenceOptions[o]}</label>
          ))}
        </RadioGroup>
      </fieldset>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-medium">{c.source}</legend>
        <p className="mt-1 text-xs text-muted-foreground">{c.sourceHint}</p>
        <RadioGroup value={draft.information_source_type} onValueChange={(v) => set('information_source_type', v as SourceType)} className="mt-3 grid gap-2 sm:grid-cols-3" aria-invalid={Boolean(errors.information_source_type)}>
          {(['witnessed', 'heard', 'assumption'] as const).map((o) => (
            <label key={o} className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg border p-3.5 text-sm transition-colors', draft.information_source_type === o ? 'border-primary bg-accent' : 'bg-surface hover:border-primary/40')}>
              <RadioGroupItem value={o} />{c.sourceOptions[o]}
            </label>
          ))}
        </RadioGroup>
        {errors.information_source_type && <p role="alert" className="mt-2 text-xs text-destructive">{errors.information_source_type}</p>}
      </fieldset>
      <Field id="description" label={c.description} error={errors.description} className="sm:col-span-2" hint={c.descriptionHint}>
        <Textarea id="description" rows={8} spellCheck lang="uz" maxLength={5000} value={draft.description} onChange={(e) => set('description', e.target.value)} aria-invalid={Boolean(errors.description)} aria-describedby="description-hint description-count" />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{savedAt ? `${c.draftSaved} · ${c.spellcheck}` : c.spellcheck}</span>
          <span id="description-count" className={cn('tabular', draft.description.trim().length < 30 && 'text-gold-600')}>{draft.description.length} / 5000</span>
        </div>
      </Field>
    </div>,

    // 3. Dalillar -----------------------------------------------------------
    <div key="evidence">
      <h2 className="text-xl">{c.evidenceTitle}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{c.evidenceOptional}</p>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files) }}
        className={cn('mt-5 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors', dragOver ? 'border-primary bg-accent' : 'bg-muted/30')}
      >
        <motion.span animate={dragOver ? { y: -4, scale: 1.08 } : { y: 0, scale: 1 }}><UploadCloud className="size-9 text-primary" aria-hidden /></motion.span>
        <p className="mt-3 font-medium">{c.dropzone}</p>
        <p className="mt-1 text-xs text-muted-foreground">{c.dropzoneHint}</p>
        <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => inputRef.current?.click()}>{t.common.open}</Button>
        <input ref={inputRef} type="file" multiple accept={ACCEPT_ATTR} className="sr-only" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }} />
      </div>
      {files.length > 0 && (
        <ul className="mt-4 grid gap-2">
          {files.map((p) => {
            const Icon = kindIcon[EVIDENCE_TYPES[detectType(p.file) ?? '']?.kind ?? 'doc']
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-lg border bg-surface p-3">
                <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.file.name}</p>
                  <p className="text-xs text-muted-foreground">{formatBytes(p.file.size)}</p>
                  {submitting && <Progress value={p.progress} className="mt-2 h-1.5" />}
                  {p.error && <p className="mt-1 text-xs text-destructive">{p.error}</p>}
                </div>
                {p.done ? <Check className="size-4 text-emerald" aria-hidden /> : !submitting && (
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t.common.delete} onClick={() => setFiles((all) => all.filter((x) => x.id !== p.id))}><X aria-hidden /></Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <label className="mt-5 flex items-start gap-3 text-sm">
        <Switch checked={stripExif} onCheckedChange={setStripExif} className="mt-0.5" />
        <span>{c.stripExif}</span>
      </label>
      <div className="mt-5 grid gap-3 text-sm">
        <p className="flex gap-2.5 rounded-lg bg-accent p-4 text-accent-foreground"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{c.evidenceAdvice}</p>
        {docWarning && <p className="flex gap-2.5 rounded-lg bg-gold-100 p-4 text-navy"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{c.docMetaWarning}</p>}
        <p className="text-xs text-muted-foreground">{c.uploadAfterSubmit}</p>
      </div>
    </div>,

    // 4. Maxfiylik ----------------------------------------------------------
    <div key="privacy">
      <h2 className="text-xl">{c.privacyTitle}</h2>
      <p className="mt-2 flex gap-2.5 rounded-lg bg-gold-100 p-4 text-sm text-navy"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{c.privacyNotAnonymous}</p>
      <div role="radiogroup" aria-label={c.privacyTitle} className="mt-5 grid gap-3 md:grid-cols-2">
        {(['confidential', 'unnamed'] as const).map((k) => {
          const on = draft.privacy_level === k
          return (
            <button key={k} type="button" role="radio" aria-checked={on} onClick={() => set('privacy_level', k)}
              className={cn('flex flex-col gap-3 rounded-xl border p-5 text-left transition-[border-color,background-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', on ? 'border-primary bg-accent shadow-glow' : 'bg-surface hover:border-primary/40')}>
              <span className="flex items-center justify-between">
                <span className="text-lg font-semibold">{c.privacy[k].title}</span>
                <span className={cn('grid size-5 place-items-center rounded-full border', on ? 'border-primary bg-primary' : 'border-input')}>{on && <span className="size-2 rounded-full bg-white" />}</span>
              </span>
              <span className="text-sm leading-relaxed text-muted-foreground">{c.privacy[k].text}</span>
            </button>
          )
        })}
      </div>
      {errors.privacy_level && <p role="alert" className="mt-3 text-sm text-destructive">{errors.privacy_level}</p>}
      <div className="mt-6 overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[480px] text-sm">
          <caption className="border-b px-4 py-3 text-left font-medium">{c.whoSees}</caption>
          <thead><tr className="text-left text-xs text-muted-foreground"><th className="px-4 py-2 font-medium">{t.home.privacy.role}</th><th className="px-4 py-2 font-medium">{t.home.privacy.content}</th><th className="px-4 py-2 font-medium">{t.home.privacy.identity}</th></tr></thead>
          <tbody>{t.home.privacy.rows.map((r) => <tr key={r.role} className="border-t"><td className="px-4 py-2.5 font-medium">{r.role}</td><td className="px-4 py-2.5 text-muted-foreground">{r.content}</td><td className="px-4 py-2.5">{r.identity}</td></tr>)}</tbody>
        </table>
      </div>
    </div>,

    // 5. Tasdiqlash ---------------------------------------------------------
    <div key="preview">
      <h2 className="text-xl">{c.previewTitle}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{c.previewText}</p>
      <dl className="mt-5 divide-y rounded-xl border bg-surface">
        {[
          { step: 0, label: c.steps[0], value: category ? c.categories[category.code as keyof typeof c.categories] ?? category.title : '—' },
          { step: 1, label: c.faculty, value: ref.faculties.find((x) => x.id === draft.faculty_id)?.name ?? c.facultyUnknown },
          { step: 1, label: c.direction, value: directions.find((x) => x.id === draft.direction_id)?.name ?? '—' },
          { step: 1, label: c.subject, value: draft.subject || '—' },
          { step: 1, label: c.incidentDate, value: draft.incident_date ? formatDate(draft.incident_date) : '—' },
          { step: 1, label: c.location, value: draft.incident_location || '—' },
          { step: 1, label: c.occurrence, value: c.occurrenceOptions[draft.occurrence] },
          { step: 1, label: c.source, value: draft.information_source_type ? c.sourceOptions[draft.information_source_type] : '—' },
          { step: 1, label: c.description, value: draft.description, long: true },
          { step: 2, label: c.evidenceTitle, value: files.length ? files.map((p) => p.file.name).join(', ') : '—' },
          { step: 3, label: c.privacyTitle, value: draft.privacy_level ? c.privacy[draft.privacy_level].title : '—' },
        ].map((row, i) => (
          <div key={i} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[200px_1fr_auto] sm:items-start sm:gap-4">
            <dt className="text-sm text-muted-foreground">{row.label}</dt>
            <dd className={cn('text-sm', row.long && 'whitespace-pre-wrap')}>{row.value}</dd>
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => go(row.step)} aria-label={`${t.common.edit}: ${row.label}`}><Pencil aria-hidden /></Button>
          </div>
        ))}
      </dl>
    </div>,
  ]

  return (
    <div>
      <h1 className="text-3xl md:text-4xl">{c.newTitle}</h1>
      <nav aria-label={c.newTitle} className="mt-6">
        <ol className="flex gap-2 overflow-x-auto pb-1">
          {c.steps.map((label, i) => (
            <li key={label} className="shrink-0">
              <button type="button" onClick={() => i < step && go(i)} disabled={i > step} aria-current={i === step ? 'step' : undefined}
                className={cn('flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors', i === step ? 'border-primary bg-primary text-white' : i < step ? 'border-emerald/40 bg-emerald-100 text-emerald-600 dark:bg-emerald/10 dark:text-emerald' : 'text-muted-foreground')}>
                <span className="tabular">{i < step ? <Check className="size-3.5" aria-hidden /> : i + 1}</span>{label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <Card className="mt-6 p-6 md:p-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }}>
            {stepView[step]}
          </motion.div>
        </AnimatePresence>
        <div className="mt-8 flex items-center justify-between gap-3 border-t pt-6">
          {step > 0 ? <Button type="button" variant="ghost" onClick={() => go(step - 1)} disabled={submitting}>{t.common.back}</Button> : <span />}
          {step < 4 ? (
            <Button type="button" onClick={() => go(step + 1)}>{t.common.next}</Button>
          ) : (
            <Button type="button" onClick={submit} loading={submitting}><ShieldCheck aria-hidden />{submitting ? c.submitting : c.submit}</Button>
          )}
        </div>
      </Card>
    </div>
  )
}
