import { Link } from 'react-router-dom'
import { useI18n } from '@/i18n'
import { usePublicSettings } from '@/hooks/useData'
import { ExternalLink } from 'lucide-react'
import { UNIVERSITY } from '@/lib/university'
import { BrandMark } from './Brand'

export function SiteFooter() {
  const { t } = useI18n()
  const { data } = usePublicSettings()
  const email = typeof data?.contact_email === 'string' ? data.contact_email : null
  const phone = typeof data?.contact_phone === 'string' ? data.contact_phone : null
  const links = [
    { to: '/loyiha-haqida', label: t.nav.about },
    { to: '/sahifa/maxfiylik-siyosati', label: t.footer.privacy },
    { to: '/sahifa/foydalanish-shartlari', label: t.footer.terms },
    { to: '/murojaat', label: t.nav.report },
    { to: '/sorovnomalar', label: t.nav.surveys },
    { to: '/sahifa/boglanish', label: t.footer.contact },
  ]
  const legal = [
    { to: '/sahifa/murojaatlarni-korib-chiqish', label: t.footer.reviewProcedure },
    { to: '/sahifa/shaxsiy-malumotlarni-himoya', label: t.footer.dataProtection },
    { to: '/sahifa/qarorga-etiroz', label: t.footer.appeal },
    { to: '/sahifa/murojaatchilarni-himoya', label: t.footer.reporterProtection },
    { to: '/sertifikat', label: t.footer.verifyCertificate },
  ]
  return (
    <footer className="mt-24 border-t bg-surface/60">
      <div className="container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <div className="flex items-center gap-3">
            <BrandMark className="size-10" />
            <p className="text-lg font-bold tracking-tight">HALOL TA’LIM</p>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t.common.initiative}.</p>
          {(email || phone) && (
            <p className="mt-4 text-sm text-muted-foreground">
              {email && <a className="hover:text-foreground" href={`mailto:${email}`}>{email}</a>}
              {email && phone && <br />}
              {phone && <a className="hover:text-foreground" href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a>}
            </p>
          )}
        </div>
        <nav aria-label={t.footer.links}>
          <p className="text-sm font-semibold">{t.footer.links}</p>
          <ul className="mt-4 grid gap-2.5 text-sm text-muted-foreground">
            {links.map((l) => <li key={l.to}><Link className="hover:text-foreground" to={l.to}>{l.label}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label={t.footer.legal}>
          <p className="text-sm font-semibold">{t.footer.legal}</p>
          <ul className="mt-4 grid gap-2.5 text-sm text-muted-foreground">
            {legal.map((l) => <li key={l.to}><Link className="hover:text-foreground" to={l.to}>{l.label}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label={t.footer.university}>
          <p className="text-sm font-semibold">{t.footer.university}</p>
          <ul className="mt-4 grid gap-2.5 text-sm text-muted-foreground">
            {UNIVERSITY.links.map((l) => (
              <li key={l.key}>
                <a className="inline-flex items-center gap-1.5 hover:text-foreground" href={l.href} target="_blank" rel="noopener noreferrer">
                  {t.footer[l.key]}<ExternalLink className="size-3 opacity-60" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{UNIVERSITY.address}</p>
        </nav>
      </div>
      <div className="border-t">
        <p className="container py-6 text-xs text-muted-foreground">{t.footer.rights}</p>
      </div>
    </footer>
  )
}
