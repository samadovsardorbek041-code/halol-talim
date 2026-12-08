import { motion } from 'framer-motion'
import { useI18n } from '@/i18n'
import { passwordScore } from '@/lib/validation'

const COLORS = ['#EF4444', '#F97316', '#D4AF37', '#2563EB', '#10B981']

export function PasswordStrength({ value }: { value: string }) {
  const { t } = useI18n()
  const score = passwordScore(value)
  return (
    <div aria-live="polite">
      <div className="flex gap-1.5" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full" initial={false} animate={{ width: value && i <= score ? '100%' : '0%', backgroundColor: COLORS[score] }} transition={{ duration: 0.35 }} />
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{t.auth.register.strengthLabel}: <span className="font-medium" style={{ color: value ? COLORS[score] : undefined }}>{value ? t.auth.register.strength[score] : '—'}</span></p>
    </div>
  )
}
