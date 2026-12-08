import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'

/** Pochta tasdiqlash havolasidan qaytish: sessiya o‘rnatilgach kabinetga yo‘naltiradi */
export default function AuthCallback() {
  const { t } = useI18n()
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  useEffect(() => {
    if (loading) return
    const id = setTimeout(() => navigate(session ? '/kabinet' : '/kirish', { replace: true }), session ? 0 : 2500)
    return () => clearTimeout(id)
  }, [session, loading, navigate])
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status">
      <div className="flex items-center gap-3 text-muted-foreground"><span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />{t.auth.callback}</div>
    </div>
  )
}
