import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, XCircle } from 'lucide-react'
import { useI18n } from '@/i18n'
import { rpc } from '@/lib/api'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

type Result = { valid: boolean; holder?: string; quiz_title?: string; score?: number; level?: string; issued_at?: string }

export default function VerifyCertificate() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { t, formatDate } = useI18n()
  const [value, setValue] = useState(code ?? '')
  const { data, isFetching } = useQuery({ queryKey: ['cert', code], enabled: Boolean(code), queryFn: () => rpc<Result>('verify_certificate', { p_code: code }) })
  return (
    <div className="container max-w-xl py-16">
      <h1 className="text-3xl">{t.certificate.title}</h1>
      <p className="mt-3 text-muted-foreground">{t.certificate.text}</p>
      <form className="mt-6 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim()) navigate(`/sertifikat/${value.trim().toUpperCase()}`) }}>
        <Input aria-label={t.certificate.title} value={value} onChange={(e) => setValue(e.target.value)} placeholder="HTC-XXXXXXXXXX" className="font-medium uppercase tracking-wider" />
        <Button type="submit" loading={isFetching}>{t.certificate.submit}</Button>
      </form>
      {data && (
        <Card className="mt-8 p-6" role="status">
          {data.valid ? (
            <>
              <p className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald"><BadgeCheck className="size-5" aria-hidden />{t.certificate.valid}</p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">{t.certificate.holder}</dt><dd className="font-medium">{data.holder}</dd></div>
                <div><dt className="text-muted-foreground">{t.quiz.title}</dt><dd className="font-medium">{data.quiz_title} · {data.score}%</dd></div>
                <div><dt className="text-muted-foreground">{t.certificate.issued}</dt><dd className="font-medium">{formatDate(data.issued_at)}</dd></div>
              </dl>
            </>
          ) : (
            <p className="flex items-center gap-2 font-semibold text-destructive"><XCircle className="size-5" aria-hidden />{t.certificate.invalid}</p>
          )}
        </Card>
      )}
    </div>
  )
}
