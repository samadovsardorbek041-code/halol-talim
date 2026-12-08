import { Link } from 'react-router-dom'
import { ClipboardList, FilePlus2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, EmptyState, ErrorBox, Skeleton, Table, TBody, TD, TH, THead, TR } from '@/components/ui/misc'
import { StatusBadge } from '@/components/complaints/parts'
import { PageHeader } from '@/components/layout/Layouts'
import { errorMessage } from '@/lib/errors'
import { useMyComplaints } from './Dashboard'

export default function MyComplaints() {
  const { t, formatDate } = useI18n()
  const { data, isLoading, error, refetch } = useMyComplaints()
  const l = t.complaint.list
  return (
    <div>
      <PageHeader title={l.title} actions={<Button asChild><Link to="/kabinet/murojaat/yangi"><FilePlus2 aria-hidden />{t.student.nav.newComplaint}</Link></Button>} />
      {error ? <ErrorBox message={errorMessage(t, error)} onRetry={() => refetch()} retryLabel={t.common.retry} /> : isLoading ? <Skeleton className="h-64" /> : !data?.length ? (
        <EmptyState icon={ClipboardList} title={t.student.noComplaints} />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <THead><TR><TH>{l.code}</TH><TH>{l.category}</TH><TH>{t.common.status}</TH><TH>{l.privacy}</TH><TH>{l.created}</TH><TH>{l.updated}</TH></TR></THead>
            <TBody>
              {data.map((c) => (
                <TR key={c.id}>
                  <TD><Link to={`/kabinet/murojaatlar/${c.id}`} className="font-medium tabular text-primary hover:underline">{c.tracking_code}</Link></TD>
                  <TD className="max-w-[260px]">{t.complaint.categories[c.category_code as keyof typeof t.complaint.categories] ?? c.category_title}</TD>
                  <TD><StatusBadge status={c.status} /></TD>
                  <TD><Badge variant="outline">{t.complaint.privacyLevels[c.privacy_level]}</Badge></TD>
                  <TD className="whitespace-nowrap text-muted-foreground">{formatDate(c.created_at)}</TD>
                  <TD className="whitespace-nowrap text-muted-foreground">{formatDate(c.updated_at)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
