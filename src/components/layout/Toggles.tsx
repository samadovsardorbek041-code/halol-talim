import { Check, Globe, Monitor, Moon, Sun } from 'lucide-react'
import { locales, useI18n } from '@/i18n'
import { useTheme } from '@/hooks/useTheme'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/overlay'

export function LanguageSwitcher() {
  const { t, locale, setLocale } = useI18n()
  const current = locales.find((l) => l.code === locale)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5 px-2.5" aria-label={`${t.nav.language}: ${current?.label}`}>
          <Globe aria-hidden /> <span className="text-xs font-semibold">{current?.short}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((l) => (
          <DropdownMenuItem key={l.code} onSelect={() => setLocale(l.code)} lang={l.code}>
            <span className="flex-1">{l.label}</span>
            {l.code === locale && <Check className="text-primary" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ThemeToggle() {
  const { t } = useI18n()
  const { theme, resolved, setTheme } = useTheme()
  const options = [
    { v: 'light' as const, label: t.nav.themeLight, icon: Sun },
    { v: 'dark' as const, label: t.nav.themeDark, icon: Moon },
    { v: 'system' as const, label: t.nav.themeSystem, icon: Monitor },
  ]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t.nav.theme}>
          {resolved === 'dark' ? <Moon aria-hidden /> : <Sun aria-hidden />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map(({ v, label, icon: Icon }) => (
          <DropdownMenuItem key={v} onSelect={() => setTheme(v)}>
            <Icon aria-hidden /> <span className="flex-1">{label}</span>
            {theme === v && <Check className="text-primary" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
