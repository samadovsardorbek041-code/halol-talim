import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useI18n } from '@/i18n'
import { rpc, uploadMedia } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import type { ComplaintStatus } from '@/lib/types'
import { Button } from '@/components/ui/button'

export type StaffMember = { user_id: string; name: string; email: string | null; roles: string[] }

export function useStaff(enabled = true) {
  return useQuery({ queryKey: ['staff'], enabled, queryFn: () => rpc<StaffMember[]>('admin_list_staff') })
}

/** Server bilan bir xil o‘tish qoidalari (faqat UI uchun; tekshiruv serverda) */
export const TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  received: ['preliminary_review', 'info_requested', 'closed'],
  preliminary_review: ['info_requested', 'under_investigation', 'reviewed', 'closed'],
  info_requested: ['preliminary_review', 'under_investigation', 'closed'],
  under_investigation: ['info_requested', 'reviewed'],
  reviewed: ['under_investigation'],
  confirmed: ['closed'],
  not_confirmed: ['closed'],
  closed: [],
}

/** Jonli yangilanish: ochiq sahifadagi ro‘yxatlarni har 20 soniyada yangilab turish */
export function useRealtimeInvalidate(table: string, keys: unknown[][]) {
  const qc = useQueryClient()
  const keyRef = useRef(keys)
  keyRef.current = keys
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') keyRef.current.forEach((k) => qc.invalidateQueries({ queryKey: k }))
    }
    const id = window.setInterval(tick, 20_000)
    return () => window.clearInterval(id)
  }, [table, qc])
}

/** media/branding saqlash joyiga fayl yuklab, ommaviy URL qaytaradi (prefix — faqat moslik uchun) */
export async function uploadPublic(bucket: 'media' | 'branding', file: File, _prefix?: string) {
  return uploadMedia(bucket, file)
}

export function ImageUpload({ value, onChange, bucket = 'media', prefix, label, accept = 'image/png,image/jpeg,image/webp' }: {
  value: string | null | undefined; onChange: (url: string | null) => void; bucket?: 'media' | 'branding'; prefix: string; label: string; accept?: string
}) {
  const { t } = useI18n()
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex items-center gap-4">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted">
        {value ? (accept.includes('pdf') && value.endsWith('.pdf') ? <span className="text-xs">PDF</span> : <img src={value} alt="" className="h-full w-full object-contain" />) : <ImagePlus className="size-6 text-muted-foreground" aria-hidden />}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => ref.current?.click()}>
          {busy && <Loader2 className="animate-spin" aria-hidden />}{label}
        </Button>
        {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>{t.common.delete}</Button>}
      </div>
      <input ref={ref} type="file" accept={accept} className="sr-only" onChange={async (e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        setBusy(true)
        try {
          onChange(await uploadPublic(bucket, file, prefix))
        } catch (err) {
          toast.error(errorMessage(t, err))
        } finally {
          setBusy(false)
        }
      }} />
    </div>
  )
}

export function StatTile({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border bg-surface p-5 shadow-soft">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
