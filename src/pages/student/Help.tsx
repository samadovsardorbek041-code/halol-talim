import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Bot, Send, UserRound } from 'lucide-react'
import { useI18n } from '@/i18n'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { Faq } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/input'
import { Markdown } from '@/components/common/Markdown'
import { useFaqs } from '@/pages/public/Faq'

type Msg = { role: 'user' | 'assistant'; content: string; faq?: { question: string; answer: string }[] }

const norm = (s: string) => s.toLowerCase().replace(/[‘’ʻʼ'`]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ')

/** Server ishlamasa ham ishlaydigan oddiy FAQ qidiruvi */
function localFaq(faqs: Faq[], text: string) {
  const words = norm(text).split(/\s+/).filter((w) => w.length > 2)
  return faqs
    .map((f) => {
      const hay = norm(`${f.question} ${f.keywords.join(' ')}`)
      return { f, score: words.reduce((s, w) => s + (hay.includes(w.slice(0, Math.max(4, w.length - 2))) ? 1 : 0), 0) }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => ({ question: x.f.question, answer: x.f.answer }))
}

export default function Help() {
  const { t, locale } = useI18n()
  const { data: faqs } = useFaqs()
  const [messages, setMessages] = useState<Msg[]>([{ role: 'assistant', content: t.ai.intro }])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [faqMode, setFaqMode] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), [messages])

  const ask = async (text: string) => {
    const content = text.trim()
    if (!content || busy) return
    const history = [...messages, { role: 'user' as const, content }]
    setMessages(history)
    setInput('')
    setBusy(true)
    try {
      const res = await api.post<{ mode: 'ai' | 'faq'; answer?: string; matches?: { question: string; answer: string }[] }>('/api/ai', {
        locale,
        messages: history.filter((m) => !m.faq).slice(1).map(({ role, content }) => ({ role, content })),
      })
      if (res.mode === 'ai' && res.answer) setMessages((m) => [...m, { role: 'assistant', content: res.answer! }])
      else {
        setFaqMode(true)
        const matches = res.matches?.length ? res.matches : localFaq(faqs ?? [], content)
        setMessages((m) => [...m, { role: 'assistant', content: matches.length ? '' : t.ai.noMatch, faq: matches }])
      }
    } catch {
      setFaqMode(true)
      const matches = localFaq(faqs ?? [], content)
      setMessages((m) => [...m, { role: 'assistant', content: matches.length ? '' : t.ai.noMatch, faq: matches }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center gap-4">
        <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-royal to-emerald text-white shadow-glow"><Bot className="size-6" aria-hidden /></span>
        <div>
          <h1 className="text-3xl">{t.ai.title}</h1>
          <p className="text-muted-foreground">{t.ai.subtitle}</p>
        </div>
      </div>
      <p className="mt-6 flex gap-2.5 rounded-lg bg-gold-100 p-3.5 text-sm text-navy"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{t.ai.warning} <Link to="/kabinet/murojaat/yangi" className="font-medium underline">{t.nav.report}</Link></p>
      {faqMode && <p className="mt-3 text-xs text-muted-foreground">{t.ai.faqMode}</p>}

      <Card className="mt-5 flex h-[min(62vh,640px)] flex-col overflow-hidden">
        <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
          <AnimatePresence initial={false}>
            {messages.map((m, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('flex gap-3', m.role === 'user' && 'flex-row-reverse')}>
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', m.role === 'user' ? 'bg-muted' : 'bg-accent text-accent-foreground')}>{m.role === 'user' ? <UserRound className="size-4" aria-hidden /> : <Bot className="size-4" aria-hidden />}</span>
                <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm', m.role === 'user' ? 'rounded-tr-md bg-primary text-white' : 'rounded-tl-md bg-muted')}>
                  {m.content && (m.role === 'assistant' ? <Markdown className="prose-sm max-w-none">{m.content}</Markdown> : <p className="whitespace-pre-wrap">{m.content}</p>)}
                  {m.faq?.map((f) => (
                    <div key={f.question} className="mb-3 last:mb-0">
                      <p className="font-medium">{f.question}</p>
                      <p className="mt-1 text-muted-foreground">{f.answer}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {busy && <div className="flex gap-1.5 pl-11" aria-label={t.common.loading}>{[0, 1, 2].map((d) => <motion.span key={d} className="size-2 rounded-full bg-muted-foreground/50" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: d * 0.15 }} />)}</div>}
          <div ref={end} />
        </div>
        {messages.length === 1 && (
          <div className="flex flex-wrap gap-2 border-t px-5 py-3">
            {t.ai.suggestions.map((s) => <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground">{s}</button>)}
          </div>
        )}
        <form className="flex items-end gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); ask(input) }}>
          <Textarea aria-label={t.ai.placeholder} placeholder={t.ai.placeholder} rows={1} maxLength={2000} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input) } }} className="min-h-[44px] resize-none" />
          <Button type="submit" size="icon" disabled={!input.trim()} loading={busy} aria-label={t.common.send}><Send aria-hidden /></Button>
        </form>
      </Card>
      <p className="mt-3 text-xs text-muted-foreground">{t.ai.disclaimer}</p>
    </div>
  )
}
