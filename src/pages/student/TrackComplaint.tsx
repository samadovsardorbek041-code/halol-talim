import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useI18n } from '@/i18n'
import { rpc } from '@/lib/api'
import { TRACKING_RE } from '@/lib/validation'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/layout/Layouts'

export default function TrackComplaint() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const tr = t.student.track
  return (
    <div className="max-w-xl">
      <PageHeader title={tr.title} text={tr.text} />
      <Card className="p-6">
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={async (e) => {
          e.preventDefault()
          const c = code.trim().toUpperCase()
          if (!TRACKING_RE.test(c)) return setError(tr.notFound)
          setBusy(true)
          setError(null)
          try {
            const id = await rpc<string | null>('find_my_complaint', { p_code: c })
            if (id) navigate(`/kabinet/murojaatlar/${id}`)
            else setError(tr.notFound)
          } finally {
            setBusy(false)
          }
        }}>
          <Input aria-label={tr.title} value={code} onChange={(e) => setCode(e.target.value)} placeholder={tr.placeholder} className="uppercase tracking-wider" aria-invalid={Boolean(error)} aria-describedby={error ? 'track-error' : undefined} />
          <Button type="submit" loading={busy}><Search aria-hidden />{tr.submit}</Button>
        </form>
        {error && <p id="track-error" role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      </Card>
    </div>
  )
}
