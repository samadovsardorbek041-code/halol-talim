import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Slider } from '@/components/ui/controls'
import { Textarea } from '@/components/ui/input'
import type { Answer, SurveyQuestion } from '@/lib/types'

export function QuestionInput({ q, value, onChange }: { q: SurveyQuestion; value: Answer | undefined; onChange: (a: Answer) => void }) {
  const { t, f } = useI18n()
  const options = [...(q.survey_options ?? [])].sort((a, b) => a.display_order - b.display_order)
  const selected = new Set(value?.option_ids ?? [])
  const max = q.question_type === 'multiple' ? q.settings.max_choices ?? options.length : 1
  const base = { question_id: q.id }

  if (['single', 'yes_no', 'scenario', 'multiple'].includes(q.question_type)) {
    const multi = q.question_type === 'multiple'
    const toggle = (id: string, decline: boolean) => {
      if (!multi || decline) return onChange({ ...base, option_ids: selected.has(id) && multi ? [] : [id] })
      const next = new Set([...selected].filter((x) => !options.find((o) => o.id === x)?.is_decline))
      if (next.has(id)) next.delete(id)
      else if (next.size < max) next.add(id)
      onChange({ ...base, option_ids: [...next] })
    }
    return (
      <div role={multi ? 'group' : 'radiogroup'} aria-labelledby={`q-${q.id}`} className={cn('grid gap-2.5', q.question_type === 'yes_no' && 'sm:grid-cols-2')}>
        {multi && <p className="text-xs text-muted-foreground">{f(t.surveys.chooseUpTo, { n: max })}</p>}
        {options.map((o) => {
          const on = selected.has(o.id)
          return (
            <motion.button
              key={o.id}
              type="button"
              role={multi ? 'checkbox' : 'radio'}
              aria-checked={on}
              whileTap={{ scale: 0.985 }}
              onClick={() => toggle(o.id, o.is_decline)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg border px-4 py-3.5 text-left text-[0.95rem] transition-[border-color,background-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                on ? 'border-primary bg-accent shadow-glow' : 'bg-surface hover:border-primary/40',
                o.is_decline && !on && 'border-dashed text-muted-foreground',
              )}
            >
              <span className={cn('grid size-5 shrink-0 place-items-center border transition-colors', multi ? 'rounded-[6px]' : 'rounded-full', on ? 'border-primary bg-primary text-white' : 'border-input')}>
                {on && (multi ? <Check className="size-3.5" strokeWidth={3} /> : <span className="size-2 rounded-full bg-white" />)}
              </span>
              <span>{o.option_text}</span>
            </motion.button>
          )
        })}
      </div>
    )
  }

  const declineToggle = q.is_sensitive && (
    <button type="button" onClick={() => onChange(value?.declined ? { ...base } : { ...base, declined: true })} aria-pressed={Boolean(value?.declined)}
      className={cn('mt-3 rounded-full border border-dashed px-3.5 py-1.5 text-xs transition-colors', value?.declined ? 'border-primary bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground')}>
      {t.surveys.decline}
    </button>
  )

  if (q.question_type === 'rating') {
    const top = q.settings.max ?? 5
    return (
      <div>
        <div role="radiogroup" aria-labelledby={`q-${q.id}`} className="flex flex-wrap gap-2">
          {Array.from({ length: top }, (_, i) => i + 1).map((n) => {
            const on = value?.value === n && !value?.declined
            return (
              <motion.button key={n} type="button" role="radio" aria-checked={on} whileTap={{ scale: 0.92 }} onClick={() => onChange({ ...base, value: n })}
                className={cn('grid size-14 place-items-center rounded-lg border text-lg font-semibold tabular transition-[background-color,border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', on ? 'border-primary bg-primary text-white shadow-glow' : 'bg-surface hover:border-primary/50')}>
                {n}
              </motion.button>
            )
          })}
        </div>
        {(q.settings.min_label || q.settings.max_label) && (
          <div className="mt-2 flex max-w-[22rem] justify-between text-xs text-muted-foreground"><span>1 — {q.settings.min_label}</span><span>{top} — {q.settings.max_label}</span></div>
        )}
        {declineToggle}
      </div>
    )
  }

  if (q.question_type === 'slider') {
    const min = q.settings.min ?? 0
    const maxV = q.settings.max ?? 100
    const v = value?.value ?? Math.round((min + maxV) / 2)
    return (
      <div className="max-w-xl">
        <div className="mb-3 text-center text-3xl font-semibold tabular text-primary" aria-hidden>{value?.value ?? '—'}</div>
        <Slider min={min} max={maxV} step={q.settings.step ?? 1} value={[v]} onValueChange={([n]) => onChange({ ...base, value: n })} thumbLabel={q.question_text} />
        <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{q.settings.min_label}</span><span>{q.settings.max_label}</span></div>
        {declineToggle}
      </div>
    )
  }

  const text = value?.text ?? ''
  return (
    <div>
      <Textarea aria-labelledby={`q-${q.id}`} value={text} maxLength={2000} rows={5} onChange={(e) => onChange({ ...base, text: e.target.value })} />
      <p className="mt-1.5 text-right text-xs text-muted-foreground tabular">{text.length} / 2000</p>
    </div>
  )
}
