import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { slugify } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlay'
import { Badge, EmptyState, Skeleton, Table, TBody, TD, TH, THead, TR, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/misc'
import { Markdown } from '@/components/common/Markdown'
import { PageHeader } from '@/components/layout/Layouts'

type Row = Record<string, unknown> & { id: string; title: string; slug: string; status: string; content: string }

/** Yangiliklar va kutubxona uchun umumiy kontent muharriri (Markdown + ko‘rib chiqish) */
export function ContentAdmin({ table, title, newLabel, extraFields, columns, defaults, beforeSave }: {
  table: 'news' | 'articles'; title: string; newLabel: string
  extraFields: (v: Record<string, unknown>, set: (k: string, val: unknown) => void) => ReactNode
  columns: { label: string; render: (r: Row) => ReactNode }[]
  defaults: Record<string, unknown>
  beforeSave?: (v: Record<string, unknown>) => Record<string, unknown>
}) {
  const { t, formatDate } = useI18n()
  const qc = useQueryClient()
  const [edit, setEdit] = useState<Record<string, unknown> | null>(null)
  const [del, setDel] = useState<Row | null>(null)
  const { data, isLoading } = useQuery({ queryKey: ['admin-content', table], queryFn: async () => ((await db.from(table).select('*').order('created_at', { ascending: false })).data ?? []) as Row[] })
  const set = (k: string, val: unknown) => setEdit((e) => (e ? { ...e, [k]: val } : e))
  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin-content', table] }); qc.invalidateQueries({ queryKey: [table === 'news' ? 'news' : 'articles'] }) }

  const save = useMutation({
    mutationFn: async (v: Record<string, unknown>) => {
      const slug = String(v.slug || slugify(String(v.title ?? '')))
      if (!String(v.title ?? '').trim() || !String(v.content ?? '').trim()) throw new Error(t.validation.required)
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error(t.validation.slug)
      const { id, created_at: _c, updated_at: _u, ...rest } = v as Record<string, unknown> & { id?: string }
      void _c; void _u
      const row = beforeSave ? beforeSave({ ...rest, slug }) : { ...rest, slug }
      const res = id ? await db.from(table).update(row).eq('id', id) : await db.from(table).insert(row)
      if (res.error) throw res.error
    },
    onSuccess: () => { setEdit(null); refresh(); toast.success(t.common.saved) },
    onError: (e) => toast.error(errorMessage(t, e) === t.errors.generic ? (e as Error).message : errorMessage(t, e)),
  })
  const remove = useMutation({
    mutationFn: async (r: Row) => { const { error } = await db.from(table).delete().eq('id', r.id); if (error) throw error },
    onSuccess: () => { setDel(null); refresh() },
    onError: (e) => toast.error(errorMessage(t, e)),
  })

  return (
    <div>
      <PageHeader title={title} actions={<Button onClick={() => setEdit({ ...defaults })}><Plus aria-hidden />{newLabel}</Button>} />
      {isLoading ? <Skeleton className="h-80" /> : !data?.length ? <EmptyState title={t.news.empty} /> : (
        <Card className="overflow-hidden">
          <Table>
            <THead><TR><TH>{t.common.title}</TH>{columns.map((c) => <TH key={c.label}>{c.label}</TH>)}<TH>{t.common.status}</TH><TH>{t.common.date}</TH><TH /></TR></THead>
            <TBody>
              {data.map((r) => (
                <TR key={r.id}>
                  <TD className="max-w-[320px] font-medium">{r.title}{r.is_demo === true && <Badge variant="warning" className="ml-2">{t.common.demo}</Badge>}</TD>
                  {columns.map((c) => <TD key={c.label}>{c.render(r)}</TD>)}
                  <TD><Badge variant={r.status === 'published' ? 'success' : 'neutral'}>{t.common[r.status as 'draft' | 'published' | 'archived']}</Badge></TD>
                  <TD className="whitespace-nowrap text-muted-foreground">{formatDate((r.published_at as string) ?? (r.updated_at as string))}</TD>
                  <TD className="whitespace-nowrap text-right">
                    <Button size="icon-sm" variant="ghost" aria-label={t.common.edit} onClick={() => setEdit({ ...r })}><Pencil aria-hidden /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={t.common.delete} onClick={() => setDel(r)}><Trash2 aria-hidden /></Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
      <Dialog open={Boolean(edit)} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-3xl" closeLabel={t.common.close}>
          <DialogHeader><DialogTitle>{edit?.id ? t.common.edit : newLabel}</DialogTitle></DialogHeader>
          {edit && (
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate(edit) }}>
              <Field id="ct" label={t.common.title}><Input id="ct" value={String(edit.title ?? '')} onChange={(e) => set('title', e.target.value)} /></Field>
              <Field id="cs" label={t.admin.news.slug} hint={`/${slugify(String(edit.slug || edit.title || ''))}`}><Input id="cs" value={String(edit.slug ?? '')} placeholder={slugify(String(edit.title ?? ''))} onChange={(e) => set('slug', e.target.value)} /></Field>
              {extraFields(edit, set)}
              <Tabs defaultValue="write">
                <TabsList><TabsTrigger value="write">{t.admin.news.content}</TabsTrigger><TabsTrigger value="preview">{t.common.preview}</TabsTrigger></TabsList>
                <TabsContent value="write"><Textarea aria-label={t.admin.news.content} rows={14} className="font-mono text-sm" value={String(edit.content ?? '')} onChange={(e) => set('content', e.target.value)} /></TabsContent>
                <TabsContent value="preview"><div className="max-h-[50vh] overflow-y-auto rounded-lg border p-5"><Markdown>{String(edit.content ?? '')}</Markdown></div></TabsContent>
              </Tabs>
              <Field id="cst" label={t.common.status}><SimpleSelect id="cst" value={String(edit.status ?? 'draft')} onChange={(v) => set('status', v)} options={(['draft', 'published', 'archived'] as const).map((s) => ({ value: s, label: t.common[s] }))} /></Field>
              <DialogFooter><Button type="button" variant="ghost" onClick={() => setEdit(null)}>{t.common.cancel}</Button><Button type="submit" loading={save.isPending}>{t.common.save}</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={Boolean(del)} onOpenChange={(o) => !o && setDel(null)} title={t.common.delete} description={del?.title} confirmLabel={t.common.delete} cancelLabel={t.common.cancel} destructive onConfirm={() => del && remove.mutate(del)} />
    </div>
  )
}
