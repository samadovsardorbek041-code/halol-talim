import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Newspaper } from 'lucide-react'
import { useI18n } from '@/i18n'
import { apiEnabled, db } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { NewsItem } from '@/lib/types'
import { Badge, EmptyState, Skeleton } from '@/components/ui/misc'
import { Reveal, Stagger, StaggerItem } from '@/components/motion'
import { PageHeader } from '@/components/layout/Layouts'

export default function News() {
  const { t, formatDate } = useI18n()
  const [params, setParams] = useSearchParams()
  const cat = params.get('k')
  const { data, isLoading } = useQuery({
    queryKey: ['news', 'all'],
    enabled: apiEnabled,
    queryFn: async () => {
      const { data, error } = await db.from('news').select('id,title,slug,excerpt,cover_image,category,author_name,published_at,is_demo').eq('status', 'published').order('published_at', { ascending: false }).limit(60)
      if (error) throw error
      return data as NewsItem[]
    },
  })
  const list = (data ?? []).filter((n) => !cat || n.category === cat)
  const [first, ...rest] = list
  return (
    <div className="container py-14">
      <Reveal><PageHeader title={t.news.title} text={t.news.lead} /></Reveal>
      <div className="-mx-5 mb-8 flex gap-2 overflow-x-auto px-5">
        {[['', t.common.all] as const, ...Object.entries(t.news.categories)].map(([k, label]) => (
          <button key={k || 'all'} onClick={() => setParams(k ? { k } : {})} aria-pressed={(cat ?? '') === k} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm', (cat ?? '') === k ? 'border-primary bg-primary text-white' : 'bg-surface text-muted-foreground')}>{label}</button>
        ))}
      </div>
      {isLoading ? (
        <div className="grid gap-5 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>
      ) : !first ? (
        <EmptyState icon={Newspaper} title={t.news.empty} />
      ) : (
        <Stagger className="grid gap-5 md:grid-cols-3">
          {[first, ...rest].map((n, i) => (
            <StaggerItem key={n.id} className={cn(i === 0 && 'md:col-span-2 md:row-span-2')}>
              <Link to={`/yangiliklar/${n.slug}`} className="group flex h-full flex-col overflow-hidden rounded-xl border bg-surface shadow-soft">
                <div className={cn('overflow-hidden bg-gradient-to-br from-navy to-royal', i === 0 ? 'aspect-[16/8]' : 'aspect-[16/9]')}>
                  {n.cover_image && <img src={n.cover_image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{t.news.categories[n.category as keyof typeof t.news.categories]}</span>
                    {n.is_demo && <Badge variant="warning">{t.common.demo}</Badge>}
                  </div>
                  <h2 className={cn('mt-2 font-semibold leading-snug group-hover:text-primary', i === 0 ? 'text-2xl' : 'text-base')}>{n.title}</h2>
                  {i === 0 && n.excerpt && <p className="mt-3 text-muted-foreground">{n.excerpt}</p>}
                  <p className="mt-auto pt-4 text-xs text-muted-foreground">{formatDate(n.published_at)}{n.author_name ? ` · ${n.author_name}` : ''}</p>
                </div>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      )}
    </div>
  )
}
