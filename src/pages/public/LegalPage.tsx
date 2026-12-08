import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, BadgeCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { apiEnabled, db } from '@/lib/api'
import { usePublicSettings } from '@/hooks/useData'
import type { StaticPage } from '@/lib/types'
import { Markdown } from '@/components/common/Markdown'
import { Skeleton } from '@/components/ui/misc'
import NotFound from './NotFound'

export default function LegalPage() {
  const { slug } = useParams()
  const { t, f, formatDate } = useI18n()
  const settings = usePublicSettings().data
  const { data, isLoading } = useQuery({
    queryKey: ['page', slug],
    enabled: apiEnabled && Boolean(slug),
    queryFn: async () => {
      const { data, error } = await db.from('static_pages').select('*').eq('slug', slug!).maybeSingle()
      if (error) throw error
      return data as StaticPage | null
    },
  })
  if (isLoading) return <div className="container max-w-3xl py-14"><Skeleton className="h-10 w-1/2" /><Skeleton className="mt-6 h-96" /></div>
  if (!data) return <NotFound />
  const contact = slug === 'boglanish' ? [
    [t.legal.contactEmail, settings?.contact_email], [t.legal.contactPhone, settings?.contact_phone], [t.legal.contactAddress, settings?.contact_address],
  ].filter(([, v]) => typeof v === 'string' && v) as [string, string][] : []
  return (
    <article className="container max-w-3xl py-14">
      <h1 className="text-4xl">{data.title}</h1>
      <div className="mt-4">
        {data.approval_status === 'approved' ? (
          <p className="inline-flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald"><BadgeCheck className="size-4" aria-hidden />{f(t.legal.approved, { by: data.approved_by ?? '' })} · {formatDate(data.approved_at)}</p>
        ) : (
          <p className="inline-flex items-center gap-2 rounded-full bg-gold-100 px-3 py-1 text-xs text-navy"><AlertTriangle className="size-3.5" aria-hidden />{t.legal.draft}</p>
        )}
      </div>
      <Markdown className="mt-8">{data.content}</Markdown>
      {contact.length > 0 && (
        <dl className="mt-8 grid gap-4 rounded-xl border bg-surface p-6 sm:grid-cols-3">
          {contact.map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-1 font-medium">{v}</dd></div>)}
        </dl>
      )}
    </article>
  )
}
