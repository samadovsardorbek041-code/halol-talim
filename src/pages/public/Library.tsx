import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, FileText, Film, Image as ImageIcon, Sparkles } from 'lucide-react'
import { useI18n } from '@/i18n'
import { apiEnabled, db } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Article } from '@/lib/types'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Reveal, Stagger, StaggerItem } from '@/components/motion'
import { PageHeader } from '@/components/layout/Layouts'

export const TYPE_ICON = { article: BookOpen, video: Film, infographic: ImageIcon, pdf: FileText, interactive: Sparkles }

export default function Library() {
  const { t, f } = useI18n()
  const [params, setParams] = useSearchParams()
  const active = params.get('b')
  const { data, isLoading } = useQuery({
    queryKey: ['articles'],
    enabled: apiEnabled,
    queryFn: async () => {
      const { data, error } = await db.from('articles').select('id,title,slug,summary,category,content_type,cover_image,reading_minutes,sort_order').eq('status', 'published').order('sort_order')
      if (error) throw error
      return data as Article[]
    },
  })
  const cats = Object.entries(t.library.categories) as [keyof typeof t.library.categories, string][]
  const list = (data ?? []).filter((a) => !active || a.category === active)

  return (
    <div className="container py-14">
      <Reveal><PageHeader title={t.library.title} text={t.library.lead} actions={<Button asChild variant="outline"><Link to="/kabinet/viktorina">{t.library.quizCta}</Link></Button>} /></Reveal>
      <div className="-mx-5 mb-8 overflow-x-auto px-5">
        <div className="flex gap-2" role="tablist">
          <button role="tab" aria-selected={!active} onClick={() => setParams({})} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm', !active ? 'border-primary bg-primary text-white' : 'bg-surface text-muted-foreground hover:text-foreground')}>{t.common.all}</button>
          {cats.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={active === k} onClick={() => setParams({ b: k })} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm', active === k ? 'border-primary bg-primary text-white' : 'bg-surface text-muted-foreground hover:text-foreground')}>{label}</button>
          ))}
        </div>
      </div>
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-48" />)}</div>
      ) : !list.length ? (
        <EmptyState icon={BookOpen} title={t.library.empty} />
      ) : (
        <Stagger className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {list.map((a) => {
            const Icon = TYPE_ICON[a.content_type] ?? BookOpen
            return (
              <StaggerItem key={a.id}>
                <Link to={`/akademik-halollik/${a.slug}`} className="group flex h-full flex-col rounded-xl border bg-surface p-6 shadow-soft transition-shadow hover:shadow-lift">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5"><Icon className="size-3.5" aria-hidden />{t.library.types[a.content_type]}</span>
                    {a.reading_minutes && <span>{f(t.library.readingTime, { n: a.reading_minutes })}</span>}
                  </div>
                  <h2 className="mt-4 text-lg font-semibold leading-snug group-hover:text-primary">{a.title}</h2>
                  {a.summary && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{a.summary}</p>}
                  <span className="mt-auto pt-5 text-xs font-medium text-primary">{t.library.categories[a.category as keyof typeof t.library.categories]}</span>
                </Link>
              </StaggerItem>
            )
          })}
        </Stagger>
      )}
    </div>
  )
}
