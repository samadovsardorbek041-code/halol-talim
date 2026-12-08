import { Suspense } from 'react'
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { Bell, ClipboardList, FilePlus2, FileSearch, GraduationCap, HelpCircle, LayoutDashboard, Lock, MessagesSquare, Search, UserRound } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { apiEnabled } from '@/lib/api'
import { cn } from '@/lib/utils'
import { PageTransition } from '@/components/motion'
import { SiteHeader } from './SiteHeader'
import { SiteFooter } from './SiteFooter'

export function PageLoader() {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-live="polite">
      <span className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  )
}

function ConfigBanner() {
  const { t } = useI18n()
  if (apiEnabled) return null
  return <div className="bg-gold-100 px-4 py-2 text-center text-xs text-navy">{t.common.notConfigured}</div>
}

export function PublicLayout() {
  const { t } = useI18n()
  const location = useLocation()
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{t.nav.skip}</a>
      <ConfigBanner />
      <SiteHeader />
      <main id="main" className="flex-1" tabIndex={-1}>
        <Suspense fallback={<PageLoader />}>
          <PageTransition id={location.pathname}><Outlet /></PageTransition>
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  )
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader />
  if (!session) return <Navigate to={`/kirish?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  return <>{children}</>
}

export function useStudentNav() {
  const { t } = useI18n()
  const n = t.student.nav
  return [
    { to: '/kabinet', label: n.overview, icon: LayoutDashboard, end: true },
    { to: '/kabinet/murojaat/yangi', label: n.newComplaint, icon: FilePlus2 },
    { to: '/kabinet/murojaatlar', label: n.complaints, icon: ClipboardList },
    { to: '/kabinet/kuzatish', label: n.track, icon: Search },
    { to: '/kabinet/sorovnomalar', label: n.surveys, icon: MessagesSquare },
    { to: '/kabinet/viktorina', label: n.quiz, icon: GraduationCap },
    { to: '/kabinet/bildirishnomalar', label: n.notifications, icon: Bell },
    { to: '/kabinet/profil', label: n.profile, icon: UserRound },
    { to: '/kabinet/maxfiylik', label: n.privacy, icon: Lock },
    { to: '/kabinet/yordam', label: n.help, icon: HelpCircle },
  ]
}

export function StudentLayout() {
  const { t } = useI18n()
  const items = useStudentNav()
  const location = useLocation()
  return (
    <RequireAuth>
      <div className="container grid grid-cols-1 gap-8 pb-10 pt-6 lg:grid-cols-[240px_1fr]">
        <aside aria-label={t.nav.dashboard} className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <nav className="-mx-5 overflow-x-auto px-5 lg:mx-0 lg:overflow-visible lg:px-0">
            <ul className="flex gap-1 lg:flex-col">
              {items.map(({ to, label, icon: Icon, end }) => (
                <li key={to} className="shrink-0">
                  <NavLink to={to} end={end} className={({ isActive }) => cn('flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors lg:rounded-md', isActive ? 'bg-primary text-primary-foreground lg:bg-accent lg:text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                    <Icon className="size-4" aria-hidden />
                    <span className="whitespace-nowrap">{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <div className="min-w-0">
          <Suspense fallback={<PageLoader />}>
            <PageTransition id={location.pathname}><Outlet /></PageTransition>
          </Suspense>
        </div>
      </div>
    </RequireAuth>
  )
}

export function PageHeader({ title, text, actions, icon: Icon }: { title: string; text?: string; actions?: React.ReactNode; icon?: typeof FileSearch }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="flex items-center gap-3 text-3xl md:text-4xl">
          {Icon && <Icon className="size-7 text-primary" aria-hidden />}
          {title}
        </h1>
        {text && <p className="mt-3 text-[1.02rem] leading-relaxed text-muted-foreground">{text}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
