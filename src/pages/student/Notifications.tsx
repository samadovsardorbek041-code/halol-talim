import { useNavigate } from 'react-router-dom'
import { Bell, BookOpen, CheckCheck, FileText, Megaphone, MessagesSquare, Newspaper, Trash2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useNotifications } from '@/hooks/useNotifications'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/Layouts'

const ICON = { survey: MessagesSquare, complaint: FileText, material: BookOpen, news: Newspaper, system: Megaphone }

export function NotificationList({ adminBase = false }: { adminBase?: boolean }) {
  const { t, f, formatDate } = useI18n()
  const navigate = useNavigate()
  const { items, unread, isLoading, markRead, removeRead } = useNotifications()
  return (
    <>
      <PageHeader title={t.notifications.title} text={unread ? f(t.notifications.unread, { n: unread }) : undefined} actions={
        <>
          <Button variant="outline" size="sm" disabled={!unread} onClick={() => markRead.mutate('all')}><CheckCheck aria-hidden />{t.notifications.markAll}</Button>
          <Button variant="ghost" size="sm" onClick={() => removeRead.mutate()}><Trash2 aria-hidden />{t.notifications.deleteAll}</Button>
        </>
      } />
      {isLoading ? <Skeleton className="h-64" /> : !items.length ? <EmptyState icon={Bell} title={t.notifications.empty} /> : (
        <Card className="divide-y overflow-hidden">
          {items.map((n) => {
            const Icon = ICON[n.notification_type] ?? Bell
            return (
              <button key={n.id} type="button" onClick={() => { if (!n.is_read) markRead.mutate([n.id]); if (n.link) navigate(adminBase || !n.link.startsWith('/admin') ? n.link : n.link) }}
                className={cn('flex w-full items-start gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/50', !n.is_read && 'bg-accent/40')}>
                <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-full', n.is_read ? 'bg-muted text-muted-foreground' : 'bg-primary text-white')}><Icon className="size-4" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-medium">{n.title}{!n.is_read && <span className="size-2 rounded-full bg-primary" aria-label={t.notifications.unread} />}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{n.message}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{formatDate(n.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                </span>
              </button>
            )
          })}
        </Card>
      )}
    </>
  )
}

export default function Notifications() {
  return <NotificationList />
}
