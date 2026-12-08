import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, Eye, FileText, Gavel, Lock, NotebookPen, ScrollText, Send, UserRoundSearch } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { rpc, db } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { openEvidence } from '@/lib/files'
import { cn, formatBytes } from '@/lib/utils'
import type { Attachment, ComplaintStatus, Occurrence, PrivacyLevel, SourceType } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Checkbox, RadioGroup, RadioGroupItem } from '@/components/ui/controls'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/overlay'
import { Badge, ErrorBox, Skeleton } from '@/components/ui/misc'
import { StatusBadge } from '@/components/complaints/parts'
import { TRANSITIONS, useRealtimeInvalidate, useStaff } from './shared'

type Complaint = {
  id: string; tracking_code: string; status: ComplaintStatus; privacy_level: PrivacyLevel; subject: string | null; description: string
  incident_date: string | null; incident_location: string | null; occurrence: Occurrence; information_source_type: SourceType
  assigned_reviewer_id: string | null; decision: string | null; decision_summary: string | null; decision_regulation_ref: string | null
  created_at: string; complaint_categories: { code: string; title: string } | null; faculties: { name: string } | null; directions: { name: string } | null
}
type Msg = { id: string; sender_type: 'reporter' | 'staff'; message: string; created_at: string; sender_id: string | null }
type Note = { id: string; note: string; created_at: string; author_id: string }
type AuditRow = { action: string; reason: string | null; created_at: string; actor: string | null; metadata: Record<string, unknown> }

export default function ComplaintReview() {
  const { id } = useParams()
  const { t, formatDate } = useI18n()
  const { can } = useAuth()
  const qc = useQueryClient()
  const a = t.admin.complaints
  const staff = useStaff(can('complaints.view_all') || can('complaints.assign'))
  const invalidate = () => ['admin-complaint', 'admin-messages', 'admin-notes', 'admin-audit'].forEach((k) => qc.invalidateQueries({ queryKey: [k, id] }))

  const complaint = useQuery({
    queryKey: ['admin-complaint', id],
    queryFn: async () => {
      const { data, error } = await db.from('complaints').select('*, complaint_categories(code,title), faculties(name), directions(name)').eq('id', id!).single()
      if (error) throw error
      return data as unknown as Complaint
    },
  })
  const attachments = useQuery({ queryKey: ['admin-attachments', id], queryFn: async () => (await db.from('complaint_attachments').select('*').eq('complaint_id', id!).order('created_at')).data as Attachment[] })
  const messages = useQuery({ queryKey: ['admin-messages', id], queryFn: async () => (await db.from('complaint_messages').select('*').eq('complaint_id', id!).order('created_at')).data as Msg[] })
  const notes = useQuery({ queryKey: ['admin-notes', id], enabled: can('complaints.notes'), queryFn: async () => (await db.from('complaint_notes').select('*').eq('complaint_id', id!).order('created_at')).data as Note[] })
  const audit = useQuery({ queryKey: ['admin-audit', id], queryFn: () => rpc<AuditRow[]>('admin_get_complaint_audit', { p_id: id }) })
  useRealtimeInvalidate('complaint_messages', [['admin-messages', id]])

  const [status, setStatus] = useState('')
  const [comment, setComment] = useState('')
  const [reply, setReply] = useState('')
  const [note, setNote] = useState('')
  const [reviewer, setReviewer] = useState('')
  const [decision, setDecision] = useState({ decision: '', summary: '', regulation: '', evidence: false, explanation: '', explanationNote: '' })
  const [reason, setReason] = useState('')
  const [identity, setIdentity] = useState<Record<string, string | number | boolean | null> | null>(null)

  const run = (fn: () => Promise<unknown>, after?: () => void) => async () => {
    try {
      await fn()
      toast.success(t.common.saved)
      after?.()
      invalidate()
    } catch (e) {
      toast.error(errorMessage(t, e))
    }
  }
  const changeStatus = useMutation({ mutationFn: run(() => rpc('admin_change_status', { p_id: id, p_status: status, p_comment: comment || null }), () => { setStatus(''); setComment('') }) })
  const sendReply = useMutation({ mutationFn: run(() => rpc('post_complaint_message', { p_complaint_id: id, p_message: reply }), () => setReply('')) })
  const addNote = useMutation({ mutationFn: run(async () => { const { error } = await db.from('complaint_notes').insert({ complaint_id: id, note }); if (error) throw error }, () => setNote('')) })
  const assign = useMutation({ mutationFn: run(() => rpc('admin_assign_reviewer', { p_id: id, p_reviewer: reviewer || null })) })
  const decide = useMutation({
    mutationFn: run(() => rpc('admin_decide', {
      p_id: id, p_decision: decision.decision, p_summary: decision.summary, p_regulation_ref: decision.regulation,
      p_evidence_reviewed: decision.evidence, p_explanation_obtained: decision.explanation === '' ? null : decision.explanation === 'yes', p_explanation_note: decision.explanationNote || null,
    })),
  })
  const reveal = useMutation({
    mutationFn: async () => {
      try {
        setIdentity(await rpc('admin_reveal_identity', { p_id: id, p_reason: reason }))
        setReason('')
        invalidate()
      } catch (e) {
        toast.error(errorMessage(t, e))
      }
    },
  })

  if (complaint.error) return <ErrorBox message={errorMessage(t, complaint.error)} />
  if (complaint.isLoading || !complaint.data) return <Skeleton className="h-[600px]" />
  const c = complaint.data
  const next = TRANSITIONS[c.status]
  const needComment = status === 'info_requested' || (status === 'closed' && !c.decision)
  const reviewers = (staff.data ?? []).filter((s) => s.roles.some((r) => r === 'case_reviewer' || r === 'university_admin'))
  const staffName = (uid: string | null) => staff.data?.find((s) => s.user_id === uid)?.name ?? a.unassigned

  return (
    <div>
      <Button asChild variant="link" className="mb-4"><Link to="/admin/murojaatlar"><ArrowLeft aria-hidden />{a.title}</Link></Button>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl tabular">{c.tracking_code}</h1>
        <StatusBadge status={c.status} />
        <Badge variant="outline"><Lock />{t.complaint.privacyLevels[c.privacy_level]}</Badge>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{c.complaint_categories ? t.complaint.categories[c.complaint_categories.code as keyof typeof t.complaint.categories] ?? c.complaint_categories.title : ''} · {formatDate(c.created_at)} · {a.reviewer}: {staffName(c.assigned_reviewer_id)}</p>
      <p className="mt-4 rounded-lg bg-accent px-4 py-2.5 text-sm text-accent-foreground">{a.notGuilt}</p>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="grid content-start gap-5">
          <Card className="p-6">
            <h2 className="text-lg font-semibold">{a.info}</h2>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              {[
                [a.faculty, c.faculties?.name], [t.complaint.direction, c.directions?.name], [a.subject, c.subject],
                [a.incidentDate, c.incident_date ? formatDate(c.incident_date) : null], [a.location, c.incident_location],
                [a.occurrence, t.complaint.occurrenceOptions[c.occurrence]], [a.source, t.complaint.sourceOptions[c.information_source_type]],
                [a.reporter, a.reporterHidden],
              ].map(([k, v]) => <div key={k as string}><dt className="text-muted-foreground">{k}</dt><dd className="mt-0.5 font-medium">{v || '—'}</dd></div>)}
            </dl>
            <p className="mt-5 whitespace-pre-wrap rounded-lg bg-muted/60 p-4 text-sm leading-relaxed">{c.description}</p>
            {c.decision && (
              <div className="mt-5 rounded-lg border p-4 text-sm">
                <p className="font-semibold">{a.decision}: {t.complaint.statuses[c.decision as ComplaintStatus]}</p>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{c.decision_summary}</p>
                <p className="mt-1 text-xs text-muted-foreground">{a.regulation}: {c.decision_regulation_ref}</p>
              </div>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><FileText className="size-5 text-primary" aria-hidden />{a.evidence}</h2>
            {!attachments.data?.length ? <p className="mt-3 text-sm text-muted-foreground">{a.noEvidence}</p> : (
              <ul className="mt-4 grid gap-2">
                {attachments.data.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                    <span className="flex-1">{f.file_name} <span className="text-xs text-muted-foreground">· {f.file_type.split('/')[1]} · {formatBytes(f.file_size)}</span>
                      <span className="block text-xs text-muted-foreground">{f.scan_status === 'pending' ? a.evidencePending : t.complaint.detail.scan[f.scan_status]}</span>
                    </span>
                    {can('evidence.view') && f.scan_status !== 'rejected' && <Button size="sm" variant="outline" onClick={() => openEvidence(f.id, f.file_type, f.file_name).then(() => qc.invalidateQueries({ queryKey: ['admin-audit', id] })).catch((e) => toast.error(errorMessage(t, e)))}><Eye aria-hidden />{a.viewEvidence}</Button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold">{a.messages}</h2>
            <ul className="mt-4 grid max-h-[380px] gap-3 overflow-y-auto">
              {(messages.data ?? []).map((m) => (
                <li key={m.id} className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm', m.sender_type === 'staff' ? 'ml-auto rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-muted')}>
                  <p className="whitespace-pre-wrap">{m.message}</p>
                  <p className={cn('mt-1 text-[0.7rem]', m.sender_type === 'staff' ? 'text-white/70' : 'text-muted-foreground')}>{m.sender_type === 'staff' ? staffName(m.sender_id) : a.reporter} · {formatDate(m.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                </li>
              ))}
            </ul>
            {can('complaints.update_status') && c.status !== 'closed' && (
              <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) sendReply.mutate() }}>
                <Textarea aria-label={a.reply} placeholder={a.reply} rows={2} value={reply} onChange={(e) => setReply(e.target.value)} />
                <Button type="submit" size="icon" loading={sendReply.isPending} aria-label={t.common.send}><Send aria-hidden /></Button>
              </form>
            )}
          </Card>
        </div>

        <div className="grid content-start gap-5">
          {can('complaints.update_status') && next.length > 0 && (
            <Card className="grid gap-4 p-6">
              <h2 className="text-lg font-semibold">{a.changeStatus}</h2>
              <SimpleSelect value={status} onChange={setStatus} options={next.map((s) => ({ value: s, label: t.complaint.statuses[s] }))} placeholder={a.newStatus} />
              <Field id="comment" label={status === 'info_requested' ? a.requestInfo : a.publicComment} hint={needComment ? a.commentRequired : undefined}>
                <Textarea id="comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
              </Field>
              <Button disabled={!status || (needComment && comment.trim().length < 10)} loading={changeStatus.isPending} onClick={() => changeStatus.mutate()}>{t.common.save}</Button>
            </Card>
          )}

          {can('complaints.assign') && (
            <Card className="grid gap-4 p-6">
              <h2 className="text-lg font-semibold">{a.assign}</h2>
              <SimpleSelect value={reviewer || c.assigned_reviewer_id || ''} allowNone noneLabel={a.unassigned} onChange={setReviewer} options={reviewers.map((r) => ({ value: r.user_id, label: r.name }))} placeholder={a.reviewer} />
              <Button variant="outline" loading={assign.isPending} onClick={() => assign.mutate()}>{a.assignButton}</Button>
            </Card>
          )}

          {can('complaints.decide') && !c.decision && (
            <Card className="grid gap-4 p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Gavel className="size-5 text-primary" aria-hidden />{a.decisionTitle}</h2>
              {c.status !== 'reviewed' ? <p className="text-sm text-muted-foreground">{a.decisionLocked}</p> : (
                <>
                  <RadioGroup value={decision.decision} onValueChange={(v) => setDecision((d) => ({ ...d, decision: v }))} className="grid gap-2">
                    <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="confirmed" />{a.decisionConfirmed}</label>
                    <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="not_confirmed" />{a.decisionNotConfirmed}</label>
                  </RadioGroup>
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={decision.evidence} onCheckedChange={(v) => setDecision((d) => ({ ...d, evidence: v === true }))} />{a.evidenceReviewed}</label>
                  <fieldset>
                    <legend className="text-sm font-medium">{a.explanation}</legend>
                    <RadioGroup value={decision.explanation} onValueChange={(v) => setDecision((d) => ({ ...d, explanation: v }))} className="mt-2 flex gap-4">
                      <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="yes" />{a.explanationObtained}</label>
                      <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="no" />{a.explanationNotObtained}</label>
                    </RadioGroup>
                  </fieldset>
                  {decision.explanation === 'no' && <Field id="exn" label={a.explanationNote}><Textarea id="exn" rows={2} value={decision.explanationNote} onChange={(e) => setDecision((d) => ({ ...d, explanationNote: e.target.value }))} /></Field>}
                  <Field id="reg" label={a.regulation}><Input id="reg" placeholder={a.regulationPlaceholder} value={decision.regulation} onChange={(e) => setDecision((d) => ({ ...d, regulation: e.target.value }))} /></Field>
                  <Field id="sum" label={a.summary}><Textarea id="sum" rows={4} value={decision.summary} onChange={(e) => setDecision((d) => ({ ...d, summary: e.target.value }))} /></Field>
                  <p className="text-xs text-muted-foreground">{a.noAutoPunish}</p>
                  <Button disabled={!decision.decision} loading={decide.isPending} onClick={() => decide.mutate()}>{a.decide}</Button>
                </>
              )}
            </Card>
          )}

          {can('identity.reveal') && (
            <Card className="grid gap-4 border-gold/40 p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><UserRoundSearch className="size-5 text-gold-600 dark:text-gold" aria-hidden />{a.revealTitle}</h2>
              {c.privacy_level === 'unnamed' ? <p className="text-sm text-muted-foreground">{a.revealProtected}</p> : (
                <>
                  <p className="text-sm text-muted-foreground">{a.revealText}</p>
                  <Field id="reason" label={a.revealReason}><Textarea id="reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                  <Button variant="outline" disabled={reason.trim().length < 20} loading={reveal.isPending} onClick={() => reveal.mutate()}>{a.reveal}</Button>
                </>
              )}
            </Card>
          )}

          {can('complaints.notes') && (
            <Card className="grid gap-4 p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><NotebookPen className="size-5 text-primary" aria-hidden />{a.notes}</h2>
              <p className="-mt-2 text-xs text-muted-foreground">{a.notesHint}</p>
              <ul className="grid gap-2">
                {(notes.data ?? []).map((n) => <li key={n.id} className="rounded-lg bg-muted/60 p-3 text-sm"><p className="whitespace-pre-wrap">{n.note}</p><p className="mt-1 text-xs text-muted-foreground">{staffName(n.author_id)} · {formatDate(n.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></li>)}
              </ul>
              <Textarea aria-label={a.addNote} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              <Button variant="outline" disabled={!note.trim()} loading={addNote.isPending} onClick={() => addNote.mutate()}>{a.addNote}</Button>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><ScrollText className="size-5 text-primary" aria-hidden />{a.audit}</h2>
            <ol className="mt-4 grid gap-3 border-l pl-4 text-sm">
              {(audit.data ?? []).map((r, i) => (
                <li key={i}>
                  <p className="font-medium">{r.action}</p>
                  <p className="text-xs text-muted-foreground">{r.actor ?? t.admin.audit.system} · {formatDate(r.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                  {r.reason && <p className="mt-1 text-xs">{r.reason}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <Dialog open={Boolean(identity)} onOpenChange={(o) => !o && setIdentity(null)}>
        <DialogContent closeLabel={t.common.close}>
          <DialogHeader><DialogTitle>{a.revealTitle}</DialogTitle></DialogHeader>
          {identity && (identity.available === false ? <p className="text-sm">{a.noAccountAnymore}</p> : (
            <dl className="grid gap-2 text-sm">
              {[[t.auth.register.lastName, identity.last_name], [t.auth.register.firstName, identity.first_name], [t.auth.register.patronymic, identity.patronymic], [t.auth.register.phone, identity.phone], [t.auth.register.email, identity.email], [t.auth.register.faculty, identity.faculty], [t.auth.register.direction, identity.direction], [t.auth.register.course, identity.course], [t.auth.register.group, identity.group]].map(([k, v]) => (
                <div key={k as string} className="flex justify-between gap-4 border-b pb-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{(v as string) ?? '—'}</dd></div>
              ))}
            </dl>
          ))}
        </DialogContent>
      </Dialog>
    </div>
  )
}
