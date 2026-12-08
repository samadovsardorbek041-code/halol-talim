import { useState } from 'react'
import { toast } from 'sonner'
import { Send } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useReference } from '@/hooks/useData'
import { rpc } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { PageHeader } from '@/components/layout/Layouts'

export default function Broadcast() {
  const { t, f } = useI18n()
  const ref = useReference()
  const b = t.admin.broadcast
  const [v, setV] = useState({ title: '', message: '', type: 'system', link: '', faculty: '' })
  const [busy, setBusy] = useState(false)
  return (
    <div className="max-w-2xl">
      <PageHeader title={b.title} text={b.text} />
      <Card className="p-6">
        <form className="grid gap-4" onSubmit={async (e) => {
          e.preventDefault()
          if (v.link && !/^\/[A-Za-z0-9/_\-?=&.%]*$/.test(v.link)) return toast.error(b.link)
          setBusy(true)
          try {
            const n = await rpc<number>('admin_broadcast', { p_title: v.title, p_message: v.message, p_type: v.type, p_link: v.link || null, p_faculty: v.faculty || null })
            toast.success(f(b.sent, { n }))
            setV({ title: '', message: '', type: 'system', link: '', faculty: '' })
          } catch (err) {
            toast.error(errorMessage(t, err))
          } finally {
            setBusy(false)
          }
        }}>
          <Field id="bt" label={t.common.title}><Input id="bt" maxLength={200} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          <Field id="bm" label={t.common.description}><Textarea id="bm" rows={4} maxLength={1000} value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="btype" label={b.type}><SimpleSelect id="btype" value={v.type} onChange={(x) => setV({ ...v, type: x })} options={Object.entries(b.types).map(([k, l]) => ({ value: k, label: l }))} /></Field>
            <Field id="bf" label={t.auth.register.faculty}><SimpleSelect id="bf" value={v.faculty} allowNone noneLabel={t.admin.surveys.audienceAll} onChange={(x) => setV({ ...v, faculty: x })} options={ref.faculties.map((x) => ({ value: x.id, label: x.name }))} /></Field>
          </div>
          <Field id="bl" label={b.link} optional={t.common.optional}><Input id="bl" placeholder="/sorovnomalar" value={v.link} onChange={(e) => setV({ ...v, link: e.target.value })} /></Field>
          <div><Button type="submit" loading={busy} disabled={v.title.trim().length < 3 || v.message.trim().length < 3}><Send aria-hidden />{t.common.send}</Button></div>
        </form>
      </Card>
    </div>
  )
}
