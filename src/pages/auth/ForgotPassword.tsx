import { Link } from 'react-router-dom'
import { LifeBuoy } from 'lucide-react'
import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'
import { AuthShell } from './AuthShell'

/**
 * Elektron pochta orqali tiklash yo‘q (pochta xizmati ulanmagan).
 * Talaba mas’ul xodimga murojaat qiladi; administrator panelda bir martalik havola yaratadi.
 */
export default function ForgotPassword() {
  const { t } = useI18n()
  return (
    <AuthShell title={t.auth.forgot.title}>
      <div className="flex items-start gap-3 rounded-lg border bg-accent/60 p-4 text-sm leading-relaxed text-accent-foreground">
        <LifeBuoy className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <p>{t.auth.forgot.text}</p>
      </div>
      <Button asChild size="lg" className="mt-6 w-full"><Link to="/kirish">{t.auth.forgot.submit}</Link></Button>
    </AuthShell>
  )
}
