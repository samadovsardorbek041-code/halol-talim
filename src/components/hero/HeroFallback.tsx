/** WebGL yo‘q, mobil yoki "reduced motion" holatida statik qalqon kompozitsiyasi */
export function HeroFallback({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 420 460" className="h-full w-full" role="img" aria-label={label}>
      <defs>
        <linearGradient id="hf-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#183559" /><stop offset="1" stopColor="#071426" /></linearGradient>
        <linearGradient id="hf-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E2C462" /><stop offset="1" stopColor="#B8952A" /></linearGradient>
        <radialGradient id="hf-glow" cx="0.5" cy="0.45" r="0.5"><stop offset="0" stopColor="#2563EB" stopOpacity="0.35" /><stop offset="1" stopColor="#2563EB" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="210" cy="200" r="200" fill="url(#hf-glow)" />
      {Array.from({ length: 18 }).map((_, i) => (
        <rect key={i} x={40 + ((i * 53) % 340)} y={40 + ((i * 97) % 360)} width={6 + (i % 3) * 3} height={6 + (i % 3) * 3} rx="1.5" fill={i % 5 === 0 ? '#D4AF37' : i % 2 ? '#2563EB' : '#10B981'} opacity={0.25 + (i % 4) * 0.12} />
      ))}
      <path d="M210 40c34 18 66 22 96 20v122c0 74-42 124-96 152-54-28-96-78-96-152V60c30 2 62-2 96-20Z" fill="url(#hf-body)" />
      <path d="M210 56c30 15 58 19 82 18v108c0 64-36 108-82 133-46-25-82-69-82-133V74c24 1 52-3 82-18Z" fill="none" stroke="url(#hf-gold)" strokeWidth="5" />
      <path d="m168 186 30 30 56-62" fill="none" stroke="#10B981" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="translate(210 372)">
        <path d="M-92-30c32-12 62-10 90 6v62c-28-16-58-18-90-6Z" fill="#F4F7FB" />
        <path d="M92-30c-32-12-62-10-90 6v62c28-16 58-18 90-6Z" fill="#E9EEF5" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <path d={`M-78 ${-14 + i * 12}c22-7 44-6 64 3`} stroke="#2563EB" strokeOpacity=".5" strokeWidth="3" fill="none" />
            <path d={`M78 ${-14 + i * 12}c-22-7-44-6-64 3`} stroke="#10B981" strokeOpacity=".5" strokeWidth="3" fill="none" />
          </g>
        ))}
      </g>
    </svg>
  )
}
