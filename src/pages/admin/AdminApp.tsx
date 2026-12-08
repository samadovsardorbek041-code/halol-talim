import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { BarChart3, BookOpen, Building2, ChevronsLeft, ClipboardList, FileCog, FileText, GraduationCap, KeyRound, Layers, LayoutDashboard, Library, ListTree, LogOut, Megaphone, MessagesSquare, Newspaper, ScrollText, Settings, ShieldCheck, Users } from 'lucide-react'
import { motion } from 'framer-motion'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/overlay'
import { BrandMark } from '@/components/layout/Brand'
import { LanguageSwitcher, ThemeToggle } from '@/components/layout/Toggles'
import { NotificationBell } from '@/components/layout/NotificationBell'
import { PageLoader, RequireAuth } from '@/components/layout/Layouts'
import { PageTransition } from '@/components/motion'
import { MfaGate } from './MfaGate'

const Overview = lazy(() => import('./Overview'))
const Complaints = lazy(() => import('./Complaints'))
const ComplaintReview = lazy(() => import('./ComplaintReview'))
const UsersPage = lazy(() => import('./Users'))
const Reference = lazy(() => import('./Reference'))
const SurveysAdmin = lazy(() => import('./SurveysAdmin'))
const SurveyEditor = lazy(() => import('./SurveyEditor'))
const QuizzesAdmin = lazy(() => import('./QuizzesAdmin'))
const NewsAdmin = lazy(() => import('./NewsAdmin'))
const LibraryAdmin = lazy(() => import('./LibraryAdmin'))
const PagesAdmin = lazy(() => import('./PagesAdmin'))
const Analytics = lazy(() => import('./Analytics'))
const Broadcast = lazy(() => import('./Broadcast'))
const Admins = lazy(() => import('./Admins'))
const Audit = lazy(() => import('./Audit'))
const SettingsPage = lazy(() => import('./SettingsPage'))
const MyNotifications = lazy(() => import('./MyNotifications'))

type Item = { to: string; label: string; icon: typeof ClipboardList; can: boolean; end?: boolean }

function useAdminNav(): { group: string; items: Item[] }[] {
  const { t } = useI18n()
  const { can } = useAuth()
  const n = t.admin.nav
  const groups = [
    { group: '', items: [
      { to: '/admin', label: n.overview, icon: LayoutDashboard, can: true, end: true },
      { to: '/admin/murojaatlar', label: n.complaints, icon: ClipboardList, can: can('complaints.view_all') || can('complaints.view_assigned') },
      { to: '/admin/talabalar', label: n.students, icon: Users, can: can('users.view') },
    ] },
    { group: n.reference, items: [
      { to: '/admin/fakultetlar', label: n.faculties, icon: Building2, can: can('reference.manage') },
      { to: '/admin/yonalishlar', label: n.directions, icon: ListTree, can: can('reference.manage') },
      { to: '/admin/guruhlar', label: n.groups, icon: Layers, can: can('reference.manage') },
      { to: '/admin/malumotnomalar', label: n.reference, icon: FileCog, can: can('reference.manage') },
    ] },
    { group: t.nav.integrity, items: [
      { to: '/admin/sorovnomalar', label: n.surveys, icon: MessagesSquare, can: can('surveys.manage') },
      { to: '/admin/viktorinalar', label: n.quizzes, icon: GraduationCap, can: can('quizzes.manage') },
      { to: '/admin/yangiliklar', label: n.news, icon: Newspaper, can: can('news.manage') },
      { to: '/admin/kutubxona', label: n.library, icon: Library, can: can('articles.manage') },
      { to: '/admin/sahifalar', label: n.pages, icon: FileText, can: can('pages.manage') },
    ] },
    { group: n.settings, items: [
      { to: '/admin/statistika', label: n.statistics, icon: BarChart3, can: can('analytics.view') },
      { to: '/admin/bildirishnomalar', label: n.notifications, icon: Megaphone, can: can('notifications.broadcast') },
      { to: '/admin/administratorlar', label: n.admins, icon: KeyRound, can: can('roles.manage') },
      { to: '/admin/audit', label: n.audit, icon: ScrollText, can: can('audit.view') },
      { to: '/admin/sozlamalar', label: n.settings, icon: Settings, can: can('settings.manage') },
    ] },
  ]
  return groups.map((g) => ({ ...g, items: g.items.filter((i) => i.can) })).filter((g) => g.items.length)
}

function SideNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const nav = useAdminNav()
  return (
    <nav className="grid gap-5">
      {nav.map((g) => (
        <div key={g.group || 'main'}>
          {g.group && !collapsed && <p className="mb-1.5 px-3 text-xs text-white/40">{g.group}</p>}
          <ul className="grid gap-0.5">
            {g.items.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined} className={({ isActive }) => cn('relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors', isActive ? 'text-white' : 'text-white/60 hover:bg-white/5 hover:text-white', collapsed && 'justify-center px-2')}>
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-md bg-white/10" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                      <Icon className="relative size-4 shrink-0" aria-hidden />
                      {!collapsed && <span className="relative truncate">{label}</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function Shell() {
  const { t } = useI18n()
  const { profile, access, signOut } = useAuth()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ht-admin-collapsed') === '1')
  const [mobile, setMobile] = useState(false)
  useEffect(() => localStorage.setItem('ht-admin-collapsed', collapsed ? '1' : '0'), [collapsed])
  useEffect(() => setMobile(false), [location.pathname])
  const roleNames = (access?.roles ?? []).filter((r) => r !== 'student').map((r) => t.admin.roles[r as keyof typeof t.admin.roles] ?? r)

  return (
    <div className="flex min-h-dvh bg-background">
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col bg-navy p-3 text-white transition-[width] duration-300 lg:flex', collapsed ? 'w-[68px]' : 'w-[260px]')}>
        <Link to="/admin" className={cn('mb-6 flex items-center gap-2.5 px-2 pt-1', collapsed && 'justify-center px-0')}>
          <BrandMark className="size-8" />
          {!collapsed && <span className="font-bold">HALOL TA’LIM</span>}
        </Link>
        <div className="-mx-1 flex-1 overflow-y-auto px-1"><SideNav collapsed={collapsed} /></div>
        <div className="mt-4 grid gap-1 border-t border-white/10 pt-3">
          <Link to="/" className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm text-white/60 hover:bg-white/5 hover:text-white', collapsed && 'justify-center px-2')}><BookOpen className="size-4" aria-hidden />{!collapsed && t.admin.nav.toSite}</Link>
          <button onClick={() => setCollapsed((c) => !c)} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm text-white/60 hover:bg-white/5 hover:text-white', collapsed && 'justify-center px-2')} aria-pressed={collapsed}>
            <ChevronsLeft className={cn('size-4 transition-transform', collapsed && 'rotate-180')} aria-hidden />{!collapsed && t.admin.nav.collapse}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-xl md:px-8">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobile(true)} aria-label={t.nav.menu}><ListTree aria-hidden /></Button>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{profile ? `${profile.first_name} ${profile.last_name}` : ''}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground"><ShieldCheck className="size-3 text-emerald" aria-hidden />{roleNames.join(', ')}</p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
            <NotificationBell to="/admin/xabarlar" />
            <Button variant="ghost" size="icon-sm" aria-label={t.nav.logout} onClick={() => signOut()}><LogOut aria-hidden /></Button>
          </div>
        </header>
        <main id="main" className="flex-1 px-4 py-8 md:px-8">
          <Suspense fallback={<PageLoader />}>
            <PageTransition id={location.pathname}>
              <Routes>
                <Route index element={<Overview />} />
                <Route path="murojaatlar" element={<Complaints />} />
                <Route path="murojaatlar/:id" element={<ComplaintReview />} />
                <Route path="talabalar" element={<UsersPage />} />
                <Route path="fakultetlar" element={<Reference kind="faculties" />} />
                <Route path="yonalishlar" element={<Reference kind="directions" />} />
                <Route path="guruhlar" element={<Reference kind="groups" />} />
                <Route path="malumotnomalar" element={<Reference kind="misc" />} />
                <Route path="sorovnomalar" element={<SurveysAdmin />} />
                <Route path="sorovnomalar/:id" element={<SurveyEditor />} />
                <Route path="viktorinalar" element={<QuizzesAdmin />} />
                <Route path="yangiliklar" element={<NewsAdmin />} />
                <Route path="kutubxona" element={<LibraryAdmin />} />
                <Route path="sahifalar" element={<PagesAdmin />} />
                <Route path="statistika" element={<Analytics />} />
                <Route path="bildirishnomalar" element={<Broadcast />} />
                <Route path="administratorlar" element={<Admins />} />
                <Route path="audit" element={<Audit />} />
                <Route path="sozlamalar" element={<SettingsPage />} />
                <Route path="xabarlar" element={<MyNotifications />} />
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Routes>
            </PageTransition>
          </Suspense>
        </main>
      </div>

      <Dialog open={mobile} onOpenChange={setMobile}>
        <DialogContent side="right" className="bg-navy text-white" closeLabel={t.common.close}>
          <DialogTitle className="text-white">{t.admin.title}</DialogTitle>
          <SideNav collapsed={false} onNavigate={() => setMobile(false)} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function AdminApp() {
  return (
    <RequireAuth>
      <MfaGate>
        <Shell />
      </MfaGate>
    </RequireAuth>
  )
}

