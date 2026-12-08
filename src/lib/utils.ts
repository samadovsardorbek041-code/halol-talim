import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function slugify(input: string) {
  const map: Record<string, string> = { 'o‘': 'o', 'g‘': 'g', 'oʻ': 'o', 'gʻ': 'g', sh: 'sh', ch: 'ch' }
  let s = input.toLowerCase()
  for (const [k, v] of Object.entries(map)) s = s.split(k).join(v)
  return s
    .normalize('NFKD')
    .replace(/[‘’ʻʼ'`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Ikonka nomi bazadan keladi — faqat ruxsat etilgan to‘plamdan foydalaniladi */
export const isBrowser = typeof window !== 'undefined'

export function prefersReducedMotion() {
  return isBrowser && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function isLowPowerDevice() {
  if (!isBrowser) return true
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  const small = window.matchMedia('(max-width: 767px)').matches
  return small || (nav.deviceMemory !== undefined && nav.deviceMemory < 4) || nav.connection?.saveData === true
}
