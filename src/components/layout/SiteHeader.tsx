import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { LayoutDashboard, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/overlay'
import { Logos } from './Brand'
import { LanguageSwitcher, ThemeToggle } from './Toggles'
import { NotificationBell } from './NotificationBell'

export function useNavItems() {
  const { t } = useI18n()
  return [
    { to: '/', label: t.nav.home, end: true },
    { to: '/loyiha-haqida', label: t.nav.about },
    { to: '/murojaat', label: t.nav.report },
    { to: '/sorovnomalar', label: t.nav.surveys },
    { to: '/akademik-halollik', label: t.nav.integrity },
    { to: '/statistika', label: t.nav.statistics },
    { to: '/yangiliklar', label: t.nav.news },
    { to: '/savollar', label: t.nav.faqShort, title: t.nav.faq },
  ]
}

function Hamburger({ open }: { open: boolean }) {
  return (
    <span className="relative block h-3.5 w-5" aria-hidden>
      <motion.span className="absolute left-0 top-0 h-0.5 w-5 rounded bg-current" animate={open ? { rotate: 45, y: 6 } : { rotate: 0, y: 0 }} />
      <motion.span className="absolute left-0 top-1.5 h-0.5 w-5 rounded bg-current" animate={{ opacity: open ? 0 : 1 }} />
      <motion.span className="absolute left-0 top-3 h-0.5 w-5 rounded bg-current" animate={open ? { rotate: -45, y: -6 } : { rotate: 0, y: 0 }} />
    </span>
  )
}

export function UserMenu() {
  const { t } = useI18n()
  const { profile, isStaff, signOut } = useAuth()
  const navigate = useNavigate()
  const initials = `${profile?.first_name?.[0] ?? ''}${profile?.last_name?.[0] ?? ''}`.toUpperCase() || 'HT'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-royal to-emerald text-xs font-semibold text-white ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" aria-label={t.nav.dashboard}>
          {initials}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{profile ? `${profile.first_name} ${profile.last_name}` : ''}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => navigate('/kabinet')}><LayoutDashboard /> {t.nav.dashboard}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate('/kabinet/profil')}><UserRound /> {t.student.nav.profile}</DropdownMenuItem>
        {isStaff && <DropdownMenuItem onSelect={() => navigate('/admin')}><ShieldCheck /> {t.nav.admin}</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={async () => { await signOut(); navigate('/') }}><LogOut /> {t.nav.logout}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function SiteHeader() {
  const { t } = useI18n()
  const { session } = useAuth()
  const items = useNavItems()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()

  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  return (
    <header className="sticky top-0 z-40 px-3 pt-3">
      <div className={cn('mx-auto flex h-14 max-w-[1480px] items-center gap-3 rounded-full px-3 transition-[background-color,box-shadow,border-color] duration-300 sm:px-4', scrolled ? 'glass shadow-soft' : 'border border-transparent')}>
        <Logos />
        <nav aria-label={t.nav.menu} className="mx-auto hidden nav:block">
          <ul className="flex items-center gap-0.5">
            {items.map((i) => (
              <li key={i.to}>
                <NavLink to={i.to} end={i.end} title={i.title} className={({ isActive }) => cn('relative whitespace-nowrap rounded-full px-2 py-1.5 text-[0.82rem] font-medium text-muted-foreground transition-colors hover:text-foreground', isActive && 'text-foreground')}>
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-muted" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                      {i.label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1 nav:ml-0">
          <LanguageSwitcher />
          <ThemeToggle />
          {session ? (
            <>
              <NotificationBell />
              <UserMenu />
            </>
          ) : (
            <div className="hidden items-center gap-1 sm:flex">
              <Button asChild variant="ghost" size="sm"><Link to="/kirish">{t.nav.login}</Link></Button>
              <Button asChild size="sm"><Link to="/royxatdan-otish">{t.nav.register}</Link></Button>
            </div>
          )}
          <Button variant="ghost" size="icon-sm" className="nav:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-menu" aria-label={t.nav.menu}>
            <Hamburger open={open} />
          </Button>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent side="right" id="mobile-menu" closeLabel={t.common.close} className="flex flex-col gap-6">
          <DialogTitle className="sr-only">{t.nav.menu}</DialogTitle>
          <Logos compact />
          <nav aria-label={t.nav.menu}>
            <ul className="grid gap-1">
              {items.map((i, idx) => (
                <motion.li key={i.to} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * idx }}>
                  <NavLink to={i.to} end={i.end} className={({ isActive }) => cn('block rounded-md px-3 py-2.5 text-[0.98rem] font-medium', isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60')}>
                    {i.title ?? i.label}
                  </NavLink>
                </motion.li>
              ))}
            </ul>
          </nav>
          {!session && (
            <div className="mt-auto grid gap-2">
              <Button asChild variant="outline"><Link to="/kirish">{t.nav.login}</Link></Button>
              <Button asChild><Link to="/royxatdan-otish">{t.nav.register}</Link></Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </header>
  )
}
