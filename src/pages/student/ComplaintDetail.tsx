import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, Eye, FileText, Info, Paperclip, Send, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { rpc } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { ACCEPT_ATTR, openEvidence, uploadEvidence, validateEvidence } from '@/lib/files'
import { cn, formatBytes } from '@/lib/utils'
import type { MyComplaint } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/input'
import { Badge, ErrorBox, Skeleton } from '@/components/ui/misc'
import { Progress } from '@/components/ui/controls'
import { StatusBadge, StatusTimeline } from '@/components/complaints/parts'

export default function ComplaintDetail() {
  const { id } = useParams()
  const { t, f, formatDate } = useI18n()
  const qc = useQueryClient()
  const c = t.complaint
  const d = c.detail
  const q = useQuery({ queryKey: ['my-complaint', id], enabled: Boolean(id), queryFn: () => rpc<MyComplaint>('get_my_complaint', { p_id: id }), refetchInterval: 30_000 })
  const [msg, setMsg] = useState('')
  const [upload, setUpload] = useState<{ name: string; progress: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const send = useMutation({
    mutationFn: () => rpc('post_complaint_message', { p_complaint_id: id, p_message: msg.trim() }),
    onSuccess: () => {
      setMsg('')
      qc.invalidateQueries({ queryKey: ['my-complaint', id] })
    },
    onError: (e) => toast.error(errorMessage(t, e)),
  })

  if (q.error) return <ErrorBox message={errorMessage(t, q.error)} />
  if (q.isLoading || !q.data) return <Skeleton className="h-96" />
  const cm = q.data
  const closed = ['confirmed', 'not_confirmed', 'closed'].includes(cm.status)

  const addFile = async (file: File) => {
    const err = validateEvidence(file)
    if (err) return toast.error(t.errors[err])
    setUpload({ name: file.name, progress: 0 })
    try {
      await uploadEvidence(cm.id, file, { stripExif: true, onProgress: (progress) => setUpload({ name: file.name, progress }) })
      qc.invalidateQueries({ queryKey: ['my-complaint', id] })
    } catch (e) {
      toast.error(errorMessage(t, e))
    } finally {
      setUpload(null)
    }
  }

  return (
    <div>
      <Button asChild variant="link" className="mb-4"><Link to="/kabinet/murojaatlar"><ArrowLeft aria-hidden />{c.list.title}</Link></Button>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl tabular">{cm.tracking_code}</h1>
        <StatusBadge status={cm.status} />
        <Badge variant="outline">{c.privacyLevels[cm.privacy_level]}</Badge>
      </div>
      <p className="mt-2 text-muted-foreground">{c.categories[cm.category_code as keyof typeof c.categories] ?? cm.category_title} · {formatDate(cm.created_at)}</p>

      {cm.status === 'info_requested' && (
        <p className="mt-6 flex gap-2.5 rounded-lg bg-gold-100 p-4 text-sm text-navy" role="alert"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{d.infoRequested}</p>
      )}

      <div className="mt-8 grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="self-start p-6">
          <h2 className="mb-5 text-lg font-semibold">{d.timeline}</h2>
          <StatusTimeline history={cm.history} current={cm.status} />
        </Card>

        <div className="grid gap-5">
          {cm.decision && (
            <Card className={cn('p-6', cm.decision === 'confirmed' ? 'border-emerald/40' : '')}>
              <h2 className="text-lg font-semibold">{d.decision}: {c.statuses[cm.decision]}</h2>
              {cm.decision_summary && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{cm.decision_summary}</p>}
            </Card>
          )}

          <Card className="p-6">
            <h2 className="text-lg font-semibold">{t.common.details}</h2>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              {[
                [c.faculty, cm.faculty_name], [c.direction, cm.direction_name], [c.subject, cm.subject],
                [c.incidentDate, cm.incident_date ? formatDate(cm.incident_date) : null], [c.location, cm.incident_location],
                [c.occurrence, c.occurrenceOptions[cm.occurrence]], [c.source, c.sourceOptions[cm.information_source_type]],
              ].map(([k, v]) => <div key={k as string}><dt className="text-muted-foreground">{k}</dt><dd className="mt-0.5">{v || '—'}</dd></div>)}
            </dl>
            <p className="mt-5 whitespace-pre-wrap rounded-lg bg-muted/60 p-4 text-sm leading-relaxed">{cm.description}</p>
            <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald" aria-hidden />
              {cm.privacy_level === 'unnamed' ? d.identityProtected : cm.identity_access_count > 0 ? f(d.identityAccess, { n: cm.identity_access_count }) : d.identityNever}
            </p>
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{d.evidence}</h2>
              {!closed && (
                <>
                  <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={Boolean(upload)}><Paperclip aria-hidden />{d.addEvidence}</Button>
                  <input ref={fileRef} type="file" accept={ACCEPT_ATTR} className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) addFile(file); e.target.value = '' }} />
                </>
              )}
            </div>
            {upload && <div className="mt-4"><p className="text-xs text-muted-foreground">{f(c.uploading, { name: upload.name })}</p><Progress value={upload.progress} className="mt-2" /></div>}
            {cm.attachments.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t.admin.complaints.noEvidence}</p> : (
              <ul className="mt-4 grid gap-2">
                {cm.attachments.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                    <FileText className="size-4 text-muted-foreground" aria-hidden />
                    <span className="flex-1">{a.file_name} <span className="text-xs text-muted-foreground">· {formatBytes(a.file_size)} · {d.scan[a.scan_status]}</span></span>
                    {a.scan_status !== 'rejected' && <Button variant="ghost" size="icon-sm" aria-label={t.common.open} onClick={() => openEvidence(a.id, a.file_type, a.file_name).catch((e) => toast.error(errorMessage(t, e)))}><Eye aria-hidden /></Button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold">{d.messages}</h2>
            <ul className="mt-4 grid max-h-[420px] gap-3 overflow-y-auto pr-1" aria-live="polite">
              {cm.messages.length === 0 && <li className="text-sm text-muted-foreground">{d.noMessages}</li>}
              {cm.messages.map((m) => (
                <li key={m.id} className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm', m.sender_type === 'reporter' ? 'ml-auto rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-muted')}>
                  <p className="whitespace-pre-wrap">{m.message}</p>
                  <p className={cn('mt-1 text-[0.7rem]', m.sender_type === 'reporter' ? 'text-white/70' : 'text-muted-foreground')}>{m.sender_type === 'reporter' ? d.you : d.staff} · {formatDate(m.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                </li>
              ))}
            </ul>
            {!closed || cm.status !== 'closed' ? (
              <form className="mt-4" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) send.mutate() }}>
                <Textarea aria-label={d.writeMessage} placeholder={d.writeMessage} value={msg} maxLength={3000} rows={3} onChange={(e) => setMsg(e.target.value)} />
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">{d.messageNote}</p>
                  <Button type="submit" size="sm" loading={send.isPending} disabled={!msg.trim()}><Send aria-hidden />{t.common.send}</Button>
                </div>
              </form>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  )
}
