import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { prefersReducedMotion } from '@/lib/utils'

/** Sarlavha qatorlarini pastdan ochib chiqaradi (GSAP) — sahifadagi yagona orkestrlangan lahza */
export function TextReveal({ lines, className, lineClassName }: { lines: string[]; className?: string; lineClassName?: string }) {
  const root = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    if (!root.current || prefersReducedMotion()) return
    const ctx = gsap.context(() => {
      gsap.from('[data-line]', { yPercent: 110, opacity: 0, duration: 1.05, ease: 'expo.out', stagger: 0.14, delay: 0.1 })
      gsap.from('[data-after-title]', { y: 14, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08, delay: 0.55 })
    }, root.current.parentElement ?? root.current)
    return () => ctx.revert()
  }, [])
  return (
    <h1 ref={root} className={className}>
      {lines.map((l) => (
        <span key={l} className="block overflow-hidden pb-[0.06em]">
          <span data-line className={lineClassName ?? 'block'}>{l}</span>
        </span>
      ))}
    </h1>
  )
}
