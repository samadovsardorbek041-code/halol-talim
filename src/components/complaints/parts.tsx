import { Banknote, CircleHelp, Copy, Files, Flag, HandCoins, Megaphone, NotebookPen, Presentation, Scale, ShieldAlert, Check, Clock, type LucideIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/misc'
import type { ComplaintStatus } from '@/lib/types'

const ICONS: Record<string, LucideIcon> = {
  banknote: Banknote, 'hand-coins': HandCoins, 'notebook-pen': NotebookPen, presentation: Presentation, files: Files,
  copy: Copy, megaphone: Megaphone, 'shield-alert': ShieldAlert, scale: Scale, 'circle-help': CircleHelp, flag: Flag,
}
export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Flag
  return <Icon className={className} aria-hidden />
}

const tone: Record<ComplaintStatus, 'default' | 'neutral' | 'success' | 'warning' | 'danger' | 'navy'> = {
  received: 'default', preliminary_review: 'default', info_requested: 'warning', under_investigation: 'default',
  reviewed: 'navy', confirmed: 'success', not_confirmed: 'neutral', closed: 'neutral',
}
export function StatusBadge({ status }: { status: ComplaintStatus }) {
  const { t } = useI18n()
  return <Badge variant={tone[status]}>{t.complaint.statuses[status]}</Badge>
}

/** Interaktiv timeline: o‘tilgan bosqichlar, joriy holat va kutilayotgan bosqichlar */
export function StatusTimeline({ history, current }: { history: { status: ComplaintStatus; comment: string | null; created_at: string }[]; current: ComplaintStatus }) {
  const { t, formatDate } = useI18n()
  const reduce = useReducedMotion()
  const done = new Set(history.map((h) => h.status))
  const path: ComplaintStatus[] = ['received', 'preliminary_review', 'under_investigation', 'reviewed']
  const finals: ComplaintStatus[] = current === 'confirmed' || current === 'not_confirmed' ? [current, 'closed'] : current === 'closed' ? ['closed'] : ['confirmed', 'closed']
  const pending = [...path, ...finals].filter((s) => !done.has(s) && s !== current)

  return (
    <ol className="relative grid gap-0">
      {history.map((h, i) => {
        const isCurrent = i === history.length - 1
        return (
          <motion.li key={`${h.status}-${h.created_at}`} className="relative flex gap-4 pb-6" initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }}>
            <span className="absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-px bg-gradient-to-b from-primary/60 to-border" aria-hidden />
            <span className={cn('relative z-10 grid size-8 shrink-0 place-items-center rounded-full', isCurrent ? 'bg-primary text-white shadow-glow' : 'bg-emerald-100 text-emerald-600 dark:bg-emerald/15 dark:text-emerald')}>
              {isCurrent ? <span className="size-2.5 rounded-full bg-white" /> : <Check className="size-4" />}
            </span>
            <div className="min-w-0 pt-1">
              <p className="font-medium">{t.complaint.statuses[h.status]}</p>
              <p className="text-xs text-muted-foreground">{formatDate(h.created_at, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
              {h.comment && <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm">{h.comment}</p>}
            </div>
          </motion.li>
        )
      })}
      {pending.map((s) => (
        <li key={s} className="relative flex gap-4 pb-6 last:pb-0 opacity-55">
          <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full border border-dashed text-muted-foreground"><Clock className="size-3.5" /></span>
          <p className="pt-1.5 text-sm text-muted-foreground">{t.complaint.statuses[s]}</p>
        </li>
      ))}
    </ol>
  )
}
