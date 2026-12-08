import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BadgeCheck, Pencil } from 'lucide-react'
import { useI18n } from '@/i18n'
import { db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { StaticPage } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlay'
import { Badge, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/misc'
import { Markdown } from '@/components/common/Markdown'
import { PageHeader } from '@/components/layout/Layouts'
import { EntityTable } from './EntityTable'

export default function PagesAdmin() {
  const { t, formatDate } = useI18n()
  const qc = useQueryClient()
  const p = t.admin.pages
  const pages = useQuery({ queryKey: ['admin-pages'], queryFn: async () => ((await db.from('static_pages').select('*').order('slug')).data ?? []) as StaticPage[] })
  const [edit, setEdit] = useState<StaticPage | null>(null)
  const save = useMutation({
    mutationFn: async ({ page, approve }: { page: StaticPage; approve: boolean }) => {
      const { error } = await db.from('static_pages').update({
        title: page.title, content: page.content,
        approval_status: approve ? 'approved' : 'draft', approved_by: approve ? page.approved_by : null, approved_at: approve ? new Date().toISOString() : null,
      }).eq('slug', page.slug)
      if (error) throw error
    },
    onSuccess: () => { setEdit(null); qc.invalidateQueries({ queryKey: ['admin-pages'] }); qc.invalidateQueries({ queryKey: ['page'] }); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e)),
  })
  return (
    <div className="grid gap-6">
      <PageHeader title={p.title} />
      {pages.isLoading ? <Skeleton className="h-64" /> : (
        <Card className="divide-y">
          {(pages.data ?? []).map((pg) => (
            <div key={pg.slug} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><p className="font-medium">{pg.title}</p><p className="text-xs text-muted-foreground">/sahifa/{pg.slug} · {formatDate(pg.updated_at)}</p></div>
              <div className="flex items-center gap-2">
                {pg.approval_status === 'approved' ? <Badge variant="success"><BadgeCheck />{pg.approved_by}</Badge> : <Badge variant="warning">{t.common.draft}</Badge>}
                <Button size="sm" variant="outline" onClick={() => setEdit(pg)}><Pencil aria-hidden />{t.common.edit}</Button>
              </div>
            </div>
          ))}
        </Card>
      )}
      <EntityTable table="faqs" title={p.faq} order="sort_order"
        fields={[
          { key: 'question', label: p.question, type: 'text', required: true },
          { key: 'answer', label: p.answer, type: 'textarea', required: true },
          { key: 'category', label: t.admin.library.category, type: 'select', required: true, options: Object.entries(t.faq.categories).map(([k, v]) => ({ value: k, label: v })), default: 'general' },
          { key: 'sort_order', label: t.common.order, type: 'number' },
          { key: 'is_active', label: t.common.active, type: 'bool' },
        ]}
        columns={[{ label: p.question, render: (r) => <span className="font-medium">{String(r.question)}</span> }, { label: t.admin.library.category, render: (r) => t.faq.categories[r.category as keyof typeof t.faq.categories] }]}
      />
      <Dialog open={Boolean(edit)} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-3xl" closeLabel={t.common.close}>
          <DialogHeader><DialogTitle>{edit?.title}</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-4">
              <Field id="pt" label={t.common.title}><Input id="pt" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
              <Tabs defaultValue="write">
                <TabsList><TabsTrigger value="write">{t.admin.news.content}</TabsTrigger><TabsTrigger value="preview">{t.common.preview}</TabsTrigger></TabsList>
                <TabsContent value="write"><Textarea aria-label={t.admin.news.content} rows={16} className="font-mono text-sm" value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} /></TabsContent>
                <TabsContent value="preview"><div className="max-h-[50vh] overflow-y-auto rounded-lg border p-5"><Markdown>{edit.content}</Markdown></div></TabsContent>
              </Tabs>
              <Field id="pa" label={p.approvedBy} hint={p.approval}><Input id="pa" value={edit.approved_by ?? ''} onChange={(e) => setEdit({ ...edit, approved_by: e.target.value })} /></Field>
              <DialogFooter>
                <Button variant="outline" loading={save.isPending} onClick={() => save.mutate({ page: edit, approve: false })}>{t.common.save} ({t.common.draft})</Button>
                <Button disabled={!edit.approved_by?.trim()} loading={save.isPending} onClick={() => save.mutate({ page: edit, approve: true })}><BadgeCheck aria-hidden />{p.markApproved}</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
