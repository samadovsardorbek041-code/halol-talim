import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '@/i18n'
import { useNotifications } from '@/hooks/useNotifications'
import { Button } from '@/components/ui/button'

export function NotificationBell({ to = '/kabinet/bildirishnomalar' }: { to?: string }) {
  const { t, f } = useI18n()
  const { unread } = useNotifications()
  return (
    <Button asChild variant="ghost" size="icon-sm" className="relative">
      <Link to={to} aria-label={unread ? `${t.nav.notifications}: ${f(t.notifications.unread, { n: unread })}` : t.nav.notifications}>
        <Bell aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-[1.1rem] place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold leading-[1.1rem] text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Link>
    </Button>
  )
}
