import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

/** Xavfsiz Markdown: xom HTML o‘chirilgan (XSS himoyasi), havolalar tekshiriladi */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('prose prose-slate dark:prose-invert prose-headings:tracking-tight prose-a:font-medium prose-table:text-sm', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={(url) => (/^(https?:|mailto:|tel:|\/|#)/i.test(url) ? url : '')}
        components={{
          a: ({ href, children }) => {
            const external = href?.startsWith('http')
            return <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>
          },
          table: ({ children }) => <div className="not-prose overflow-x-auto rounded-lg border"><table className="w-full text-sm [&_td]:border-t [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_th]:bg-muted/60 [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-left [&_th]:font-medium">{children}</table></div>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
