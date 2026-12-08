import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Switch } from '@/components/ui/controls'
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlay'
import { Badge, EmptyState, Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'

type Row = Record<string, unknown> & { id: string }
export type FieldDef = {
  key: string; label: string; type: 'text' | 'textarea' | 'number' | 'select' | 'bool'
  options?: { value: string; label: string }[]; required?: boolean; default?: unknown; placeholder?: string; pattern?: RegExp; patternMessage?: string
}

/** Universal CRUD jadvali (ma’lumotnomalar uchun). Ruxsatlar RLS orqali serverda tekshiriladi. */
export function EntityTable({ table, title, fields, columns, order = 'name', filter, toolbar, empty }: {
  table: string; title: string; fields: FieldDef[]; columns: { label: string; render: (r: Row) => ReactNode }[]
  order?: string; filter?: { key: string; value: string }; toolbar?: ReactNode; empty?: string
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleting, setDeleting] = useState<Row | null>(null)

  const key = ['admin-ref', table, filter?.value ?? '']
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      let q = db.from(table).select('*')
      if (filter?.value) q = q.eq(filter.key, filter.value)
      const { data, error } = await q.order(order)
      if (error) throw error
      return data as Row[]
    },
  })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-ref', table] })
    qc.invalidateQueries({ queryKey: ['ref'] })
  }

  const open = (row: Row | 'new') => {
    setEditing(row)
    setErrors({})
    setValues(row === 'new'
      ? Object.fromEntries(fields.map((f) => [f.key, f.key === filter?.key ? filter.value : f.default ?? (f.type === 'bool' ? true : f.type === 'number' ? 0 : '')]))
      : Object.fromEntries(fields.map((f) => [f.key, row[f.key] ?? (f.type === 'bool' ? false : '')])))
  }

  const save = useMutation({
    mutationFn: async () => {
      const e: Record<string, string> = {}
      for (const f of fields) {
        const v = values[f.key]
        if (f.required && (v === '' || v == null)) e[f.key] = t.validation.required
        else if (f.pattern && typeof v === 'string' && v && !f.pattern.test(v)) e[f.key] = f.patternMessage ?? t.validation.required
      }
      setErrors(e)
      if (Object.keys(e).length) throw new Error('VALIDATION')
      const payload = Object.fromEntries(fields.map((f) => {
        const v = values[f.key]
        if (f.type === 'number') return [f.key, v === '' ? null : Number(v)]
        if (typeof v === 'string') return [f.key, v.trim() === '' ? null : v.trim()]
        return [f.key, v]
      }))
      const res = editing === 'new' ? await db.from(table).insert(payload) : await db.from(table).update(payload).eq('id', (editing as Row).id)
      if (res.error) throw res.error
    },
    onSuccess: () => { setEditing(null); refresh(); toast.success(t.common.saved) },
    onError: (e) => { if ((e as Error).message !== 'VALIDATION') toast.error(errorMessage(t, e)) },
  })

  const remove = useMutation({
    mutationFn: async (row: Row) => {
      const { error } = await db.from(table).delete().eq('id', row.id)
      if (error) throw error
    },
    onSuccess: () => { setDeleting(null); refresh(); toast.success(t.common.deleted) },
    onError: (e) => { setDeleting(null); toast.error(errorMessage(t, e).includes(t.errors.inUse) ? t.admin.reference.inUse : errorMessage(t, e)) },
  })

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="flex flex-wrap items-center gap-2">{toolbar}<Button size="sm" onClick={() => open('new')}><Plus aria-hidden />{t.common.add}</Button></div>
      </div>
      {isLoading ? <Skeleton className="m-5 h-40" /> : !data?.length ? <EmptyState className="m-5" title={empty ?? t.library.empty} /> : (
        <Table>
          <THead><TR>{columns.map((c) => <TH key={c.label}>{c.label}</TH>)}<TH>{t.common.status}</TH><TH className="text-right">{t.common.actions}</TH></TR></THead>
          <TBody>
            {data.map((r) => (
              <TR key={r.id}>
                {columns.map((c) => <TD key={c.label}>{c.render(r)}</TD>)}
                <TD>{'is_active' in r ? (r.is_active ? <Badge variant="success">{t.common.active}</Badge> : <Badge variant="neutral">{t.common.inactive}</Badge>) : null}</TD>
                <TD className="whitespace-nowrap text-right">
                  <Button size="icon-sm" variant="ghost" aria-label={t.common.edit} onClick={() => open(r)}><Pencil aria-hidden /></Button>
                  <Button size="icon-sm" variant="ghost" aria-label={t.common.delete} onClick={() => setDeleting(r)}><Trash2 aria-hidden /></Button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent closeLabel={t.common.close}>
          <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
            {fields.map((f) => (
              <Field key={f.key} id={`f-${f.key}`} label={f.label} error={errors[f.key]}>
                {f.type === 'bool' ? (
                  <Switch id={`f-${f.key}`} checked={Boolean(values[f.key])} onCheckedChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />
                ) : f.type === 'select' ? (
                  <SimpleSelect id={`f-${f.key}`} value={String(values[f.key] ?? '')} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} options={f.options ?? []} placeholder={t.validation.select} allowNone={!f.required} />
                ) : f.type === 'textarea' ? (
                  <Textarea id={`f-${f.key}`} value={String(values[f.key] ?? '')} onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))} />
                ) : (
                  <Input id={`f-${f.key}`} type={f.type === 'number' ? 'number' : 'text'} placeholder={f.placeholder} value={String(values[f.key] ?? '')} onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))} aria-invalid={Boolean(errors[f.key])} />
                )}
              </Field>
            ))}
            <DialogFooter><Button type="button" variant="ghost" onClick={() => setEditing(null)}>{t.common.cancel}</Button><Button type="submit" loading={save.isPending}>{t.common.save}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)} title={t.common.delete} description={t.admin.reference.inUse} confirmLabel={t.common.delete} cancelLabel={t.common.cancel} destructive loading={remove.isPending} onConfirm={() => deleting && remove.mutate(deleting)} />
    </Card>
  )
}
