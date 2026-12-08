import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useI18n } from '@/i18n'
import { apiEnabled, db } from '@/lib/api'
import type { NewsItem } from '@/lib/types'
import { Markdown } from '@/components/common/Markdown'
import { Button } from '@/components/ui/button'
import { Badge, Skeleton } from '@/components/ui/misc'
import NotFound from './NotFound'

export default function NewsDetail() {
  const { slug } = useParams()
  const { t, formatDate } = useI18n()
  const { data, isLoading } = useQuery({
    queryKey: ['news', slug],
    enabled: apiEnabled && Boolean(slug),
    queryFn: async () => {
      const { data, error } = await db.from('news').select('*').eq('slug', slug!).maybeSingle()
      if (error) throw error
      return data as NewsItem | null
    },
  })
  if (isLoading) return <div className="container max-w-3xl py-14"><Skeleton className="h-10 w-2/3" /><Skeleton className="mt-6 h-80" /></div>
  if (!data) return <NotFound />
  return (
    <article className="container max-w-3xl py-14">
      <Button asChild variant="link" className="mb-6"><Link to="/yangiliklar"><ArrowLeft aria-hidden />{t.news.back}</Link></Button>
      <div className="flex items-center gap-2 text-sm text-primary">
        {t.news.categories[data.category as keyof typeof t.news.categories]}
        {data.is_demo && <Badge variant="warning">{t.common.demo}</Badge>}
      </div>
      <h1 className="mt-3 text-4xl">{data.title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{formatDate(data.published_at)}{data.author_name ? ` · ${t.news.author}: ${data.author_name}` : ''}</p>
      {data.cover_image && <img src={data.cover_image} alt="" className="mt-8 w-full rounded-xl border object-cover" />}
      <Markdown className="mt-10">{data.content}</Markdown>
    </article>
  )
}
