import { Link } from 'react-router-dom'
import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  const { t } = useI18n()
  return (
    <div className="container grid min-h-[60vh] place-items-center py-20 text-center">
      <div>
        <p className="text-7xl font-bold tracking-tighter text-primary/20">404</p>
        <h1 className="mt-4 text-3xl">{t.notFound.title}</h1>
        <p className="mt-3 text-muted-foreground">{t.notFound.text}</p>
        <Button asChild className="mt-8"><Link to="/">{t.notFound.home}</Link></Button>
      </div>
    </div>
  )
}
