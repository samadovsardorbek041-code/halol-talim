import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Bot } from 'lucide-react'
import { useI18n } from '@/i18n'
import { apiEnabled, db } from '@/lib/api'
import type { Faq as FaqT } from '@/lib/types'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, Skeleton } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Reveal } from '@/components/motion'
import { PageHeader } from '@/components/layout/Layouts'

export function useFaqs() {
  return useQuery({
    queryKey: ['faqs'],
    enabled: apiEnabled,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await db.from('faqs').select('*').eq('is_active', true).order('sort_order')
      if (error) throw error
      return data as FaqT[]
    },
  })
}

export default function Faq() {
  const { t } = useI18n()
  const { data, isLoading } = useFaqs()
  const groups = Object.entries(t.faq.categories).map(([k, label]) => ({ k, label, items: (data ?? []).filter((f) => f.category === k) })).filter((g) => g.items.length)
  return (
    <div className="container max-w-4xl py-14">
      <Reveal><PageHeader title={t.faq.title} text={t.faq.lead} actions={<Button asChild variant="outline"><Link to="/kabinet/yordam"><Bot aria-hidden />{t.faq.askAi}</Link></Button>} /></Reveal>
      {isLoading ? <Skeleton className="h-96" /> : (
        <div className="grid gap-10">
          {groups.map((g) => (
            <section key={g.k}>
              <h2 className="text-sm font-semibold text-muted-foreground">{g.label}</h2>
              <Accordion type="single" collapsible className="mt-2 rounded-xl border bg-surface px-5">
                {g.items.map((f) => (
                  <AccordionItem key={f.id} value={f.id}>
                    <AccordionTrigger>{f.question}</AccordionTrigger>
                    <AccordionContent>{f.answer}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
