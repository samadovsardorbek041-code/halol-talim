import { useEffect, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useInView, useMotionValue, useReducedMotion, useSpring, type Variants } from 'framer-motion'
import { cn } from '@/lib/utils'

const ease = [0.22, 1, 0.36, 1] as const

/** Scroll paytida bir marta paydo bo‘lish */
export function Reveal({ children, className, delay = 0, y = 18 }: { children: ReactNode; className?: string; delay?: number; y?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.7, ease, delay }}
    >
      {children}
    </motion.div>
  )
}

const containerV: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } }
const itemV: Variants = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease } } }

/** Kartalarni ketma-ket ko‘rsatish */
export function Stagger({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'ul' | 'ol' }) {
  const reduce = useReducedMotion()
  const Comp = as === 'ul' ? motion.ul : as === 'ol' ? motion.ol : motion.div
  return (
    <Comp className={className} variants={containerV} initial={reduce ? false : 'hidden'} whileInView="show" viewport={{ once: true, margin: '-40px' }}>
      {children}
    </Comp>
  )
}
export function StaggerItem({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'li' }) {
  const Comp = as === 'li' ? motion.li : motion.div
  return <Comp className={className} variants={itemV}>{children}</Comp>
}

/** Raqamni 0 dan qiymatgacha sanash */
export function AnimatedCounter({ value, className, format }: { value: number | null | undefined; className?: string; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const reduce = useReducedMotion()
  const [display, setDisplay] = useState(0)
  useEffect(() => {
    if (value == null || !inView) return
    if (reduce) return setDisplay(value)
    const controls = animate(0, value, { duration: 1.4, ease, onUpdate: (v) => setDisplay(Math.round(v)) })
    return () => controls.stop()
  }, [value, inView, reduce])
  return (
    <span ref={ref} className={cn('tabular', className)} aria-live="polite">
      {value == null ? '—' : format ? format(display) : display}
    </span>
  )
}

/** Sichqonchaga tortiladigan tugma (faqat asosiy CTA uchun) */
export function Magnetic({ children, className, strength = 0.25 }: { children: ReactNode; className?: string; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const x = useSpring(useMotionValue(0), { stiffness: 220, damping: 18 })
  const y = useSpring(useMotionValue(0), { stiffness: 220, damping: 18 })
  return (
    <motion.div
      ref={ref}
      className={cn('inline-block', className)}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse' || !ref.current) return
        const r = ref.current.getBoundingClientRect()
        x.set((e.clientX - (r.left + r.width / 2)) * strength)
        y.set((e.clientY - (r.top + r.height / 2)) * strength)
      }}
      onPointerLeave={() => {
        x.set(0)
        y.set(0)
      }}
    >
      {children}
    </motion.div>
  )
}

/** Muvaffaqiyat belgisi: doira va belgi chiziladi */
export function SuccessCheck({ size = 96 }: { size?: number }) {
  const reduce = useReducedMotion()
  const draw = (delay: number) => ({
    initial: reduce ? { pathLength: 1 } : { pathLength: 0 },
    animate: { pathLength: 1 },
    transition: { duration: 0.7, ease, delay },
  })
  return (
    <motion.svg width={size} height={size} viewBox="0 0 96 96" initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5, ease }} aria-hidden>
      <defs>
        <linearGradient id="okg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#10B981" /><stop offset="1" stopColor="#2563EB" /></linearGradient>
      </defs>
      <circle cx="48" cy="48" r="46" fill="#10B981" opacity="0.1" />
      <motion.circle cx="48" cy="48" r="38" fill="none" stroke="url(#okg)" strokeWidth="4" strokeLinecap="round" {...draw(0.1)} />
      <motion.path d="M31 49.5 43 61l23-25" fill="none" stroke="#10B981" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" {...draw(0.55)} />
    </motion.svg>
  )
}

/** Sahifa almashishi */
export function PageTransition({ children, id }: { children: ReactNode; id: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div key={id} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>
      {children}
    </motion.div>
  )
}
