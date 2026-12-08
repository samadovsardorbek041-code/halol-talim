import { useEffect, useRef } from 'react'
import { cn, isLowPowerDevice, prefersReducedMotion } from '@/lib/utils'

/** Stripe uslubidagi sekin harakatlanuvchi gradient */
export function AnimatedGradient({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div className="absolute -left-[20%] -top-[30%] h-[80%] w-[70%] animate-gradient-shift rounded-full bg-[radial-gradient(closest-side,rgba(37,99,235,0.28),transparent)] blur-2xl dark:bg-[radial-gradient(closest-side,rgba(37,99,235,0.35),transparent)]" />
      <div className="absolute -right-[10%] top-[10%] h-[70%] w-[55%] animate-gradient-shift rounded-full bg-[radial-gradient(closest-side,rgba(16,185,129,0.2),transparent)] blur-2xl [animation-delay:-6s]" />
      <div className="absolute bottom-[-30%] left-[30%] h-[60%] w-[50%] animate-gradient-shift rounded-full bg-[radial-gradient(closest-side,rgba(212,175,55,0.16),transparent)] blur-2xl [animation-delay:-11s]" />
    </div>
  )
}

/** Tarmoq zarrachalari (canvas). Mobil qurilmalar va "reduced motion" da o‘chadi. */
export function NetworkParticles({ className, density = 0.00009 }: { className?: string; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || prefersReducedMotion() || isLowPowerDevice()) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let w = 0, h = 0, raf = 0, visible = true
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    type P = { x: number; y: number; vx: number; vy: number }
    let pts: P[] = []
    const mouse = { x: -9999, y: -9999 }

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      w = r.width
      h = r.height
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const n = Math.max(18, Math.min(80, Math.round(w * h * density)))
      pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25 }))
    }
    const dark = () => document.documentElement.classList.contains('dark')
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (!visible) return
      ctx.clearRect(0, 0, w, h)
      const line = dark() ? '120,160,230' : '37,99,235'
      for (const p of pts) {
        p.x += p.vx
        p.y += p.vy
        if (p.x < 0 || p.x > w) p.vx *= -1
        if (p.y < 0 || p.y > h) p.vy *= -1
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j]
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          if (d < 130) {
            ctx.strokeStyle = `rgba(${line},${(1 - d / 130) * 0.18})`
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
        }
        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y)
        ctx.fillStyle = md < 140 ? 'rgba(16,185,129,0.85)' : `rgba(${line},0.45)`
        ctx.beginPath()
        ctx.arc(a.x, a.y, md < 140 ? 2.2 : 1.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      mouse.x = e.clientX - r.left
      mouse.y = e.clientY - r.top
    }
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(canvas)
    resize()
    tick()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
    }
  }, [density])

  return <canvas ref={ref} aria-hidden className={cn('pointer-events-none absolute inset-0 h-full w-full', className)} />
}
