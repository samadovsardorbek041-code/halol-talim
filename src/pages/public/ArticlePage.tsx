import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, FileText } from 'lucide-react'
import { useI18n } from '@/i18n'
import { apiEnabled, db } from '@/lib/api'
import type { Article } from '@/lib/types'
import { Markdown } from '@/components/common/Markdown'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/misc'
import NotFound from './NotFound'

function youtubeEmbed(url: string) {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/)
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null
}

export default function ArticlePage() {
  const { slug } = useParams()
  const { t, f, formatDate } = useI18n()
  const { data, isLoading } = useQuery({
    queryKey: ['article', slug],
    enabled: apiEnabled && Boolean(slug),
    queryFn: async () => {
      const { data, error } = await db.from('articles').select('*').eq('slug', slug!).maybeSingle()
      if (error) throw error
      return data as Article | null
    },
  })
  if (isLoading) return <div className="container max-w-3xl py-14"><Skeleton className="h-10 w-2/3" /><Skeleton className="mt-6 h-80" /></div>
  if (!data) return <NotFound />
  const embed = data.content_type === 'video' && data.media_url ? youtubeEmbed(data.media_url) : null
  return (
    <article className="container max-w-3xl py-14">
      <Button asChild variant="link" className="mb-6"><Link to="/akademik-halollik"><ArrowLeft aria-hidden />{t.library.title}</Link></Button>
      <p className="text-sm font-medium text-primary">{t.library.categories[data.category as keyof typeof t.library.categories]}</p>
      <h1 className="mt-3 text-4xl">{data.title}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {formatDate(data.updated_at)}{data.reading_minutes ? ` · ${f(t.library.readingTime, { n: data.reading_minutes })}` : ''}
      </p>
      {data.cover_image && <img src={data.cover_image} alt="" className="mt-8 w-full rounded-xl border object-cover" />}
      {embed && (
        <div className="mt-8 aspect-video overflow-hidden rounded-xl border">
          <iframe src={embed} title={data.title} className="h-full w-full" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      )}
      {data.content_type === 'video' && data.media_url && !embed && <video src={data.media_url} controls className="mt-8 w-full rounded-xl border" />}
      {data.content_type === 'pdf' && data.media_url && (
        <Button asChild variant="outline" className="mt-8"><a href={data.media_url} target="_blank" rel="noopener noreferrer"><FileText aria-hidden />{t.library.openPdf}</a></Button>
      )}
      {data.content_type === 'infographic' && data.media_url && <img src={data.media_url} alt={data.title} className="mt-8 w-full rounded-xl border" />}
      <Markdown className="mt-10">{data.content}</Markdown>
      <div className="mt-14 rounded-xl border bg-surface p-6">
        <p className="font-medium">{t.library.quizCta}</p>
        <Button asChild className="mt-4"><Link to="/kabinet/viktorina">{t.quiz.start}</Link></Button>
      </div>
    </article>
  )
}
