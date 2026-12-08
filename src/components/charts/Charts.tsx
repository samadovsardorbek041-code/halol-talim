import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts'
import { useReducedMotion } from 'framer-motion'
import { useTheme } from '@/hooks/useTheme'

export const PALETTE = ['#2563EB', '#10B981', '#D4AF37', '#0EA5E9', '#7C83F2', '#F97362', '#64748B', '#A3B4CC']

function useAxis() {
  const { resolved } = useTheme()
  return {
    tick: { fill: resolved === 'dark' ? '#9BB0CC' : '#5B6B82', fontSize: 12 },
    grid: resolved === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(7,20,38,0.07)',
    tooltip: {
      contentStyle: { borderRadius: 12, border: '1px solid rgba(127,140,160,.25)', background: resolved === 'dark' ? '#102746' : '#fff', color: resolved === 'dark' ? '#EAF0F8' : '#071426', fontSize: 13 },
      cursor: { fill: resolved === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(7,20,38,0.04)' },
    },
  }
}

export function DonutChart({ data, height = 240, label }: { data: { name: string; value: number }[]; height?: number; label: string }) {
  const a = useAxis()
  const reduce = useReducedMotion()
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <figure aria-label={label} className="relative">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none" isAnimationActive={!reduce}>
            {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
          </Pie>
          <Tooltip {...a.tooltip} />
        </PieChart>
      </ResponsiveContainer>
      <figcaption className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <span><span className="block text-2xl font-semibold tabular">{total}</span></span>
      </figcaption>
    </figure>
  )
}

export function PieChartSimple({ data, height = 240, label }: { data: { name: string; value: number }[]; height?: number; label: string }) {
  const a = useAxis()
  const reduce = useReducedMotion()
  return (
    <figure aria-label={label}>
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" outerRadius="90%" stroke="hsl(var(--surface))" strokeWidth={2} isAnimationActive={!reduce}>
            {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
          </Pie>
          <Tooltip {...a.tooltip} />
        </PieChart>
      </ResponsiveContainer>
    </figure>
  )
}

export function HorizontalBars({ data, height, label, colorBy }: { data: { name: string; value: number }[]; height?: number; label: string; colorBy?: (i: number) => string }) {
  const a = useAxis()
  const reduce = useReducedMotion()
  return (
    <figure aria-label={label}>
      <ResponsiveContainer width="100%" height={height ?? Math.max(160, data.length * 44)}>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid horizontal={false} stroke={a.grid} />
          <XAxis type="number" tick={a.tick} axisLine={false} tickLine={false} allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={180} tick={a.tick} axisLine={false} tickLine={false} />
          <Tooltip {...a.tooltip} />
          <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={18} isAnimationActive={!reduce}>
            {data.map((_, i) => <Cell key={i} fill={colorBy ? colorBy(i) : PALETTE[i % PALETTE.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  )
}

export function GroupedBars({ data, keys, height = 280, label }: { data: Record<string, string | number>[]; keys: { key: string; name: string; color: string }[]; height?: number; label: string }) {
  const a = useAxis()
  const reduce = useReducedMotion()
  return (
    <figure aria-label={label}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ left: -12, right: 8 }}>
          <CartesianGrid vertical={false} stroke={a.grid} />
          <XAxis dataKey="name" tick={a.tick} axisLine={false} tickLine={false} />
          <YAxis tick={a.tick} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip {...a.tooltip} />
          {keys.map((k) => <Bar key={k.key} dataKey={k.key} name={k.name} fill={k.color} radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={!reduce} />)}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  )
}

export function TrendChart({ data, xKey, lines, height = 260, label, area = false }: { data: Record<string, string | number | null>[]; xKey: string; lines: { key: string; name: string; color: string }[]; height?: number; label: string; area?: boolean }) {
  const a = useAxis()
  const reduce = useReducedMotion()
  if (area) {
    return (
      <figure aria-label={label}>
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart data={data} margin={{ left: -12, right: 8 }}>
            <defs>
              {lines.map((l) => (
                <linearGradient key={l.key} id={`ag-${l.key}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={l.color} stopOpacity={0.35} /><stop offset="1" stopColor={l.color} stopOpacity={0} /></linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke={a.grid} />
            <XAxis dataKey={xKey} tick={a.tick} axisLine={false} tickLine={false} />
            <YAxis tick={a.tick} axisLine={false} tickLine={false} allowDecimals={false} />
            <Tooltip {...a.tooltip} />
            {lines.map((l) => <Area key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2.5} fill={`url(#ag-${l.key})`} isAnimationActive={!reduce} />)}
          </AreaChart>
        </ResponsiveContainer>
      </figure>
    )
  }
  return (
    <figure aria-label={label}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ left: -12, right: 8 }}>
          <CartesianGrid vertical={false} stroke={a.grid} />
          <XAxis dataKey={xKey} tick={a.tick} axisLine={false} tickLine={false} />
          <YAxis tick={a.tick} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip {...a.tooltip} />
          {lines.map((l) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2.5} dot={false} isAnimationActive={!reduce} />)}
        </LineChart>
      </ResponsiveContainer>
    </figure>
  )
}

/** Diagramma bilan bir qatorda jadval ko‘rinishidagi afsona (rang + qiymat + foiz) */
export function Legend({ data, total }: { data: { name: string; value: number }[]; total?: number }) {
  const sum = total ?? data.reduce((s, d) => s + d.value, 0)
  return (
    <ul className="grid gap-2 text-sm">
      {data.map((d, i) => (
        <li key={d.name} className="flex items-center gap-2.5">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} aria-hidden />
          <span className="flex-1 text-muted-foreground">{d.name}</span>
          <span className="tabular font-medium">{d.value}</span>
          <span className="tabular w-12 text-right text-muted-foreground">{sum ? Math.round((d.value / sum) * 100) : 0}%</span>
        </li>
      ))}
    </ul>
  )
}
