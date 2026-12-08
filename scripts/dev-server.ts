// =====================================================================
// Lokal ishlab chiqish serveri: haqiqiy server kodi (server/app.ts) +
// PGlite (diskda saqlanadigan PostgreSQL, .data/pglite) + xotiradagi fayl ombori.
// Ishga tushirish: npm run dev:api   (Vite esa /api va /media so‘rovlarini shu yerga yuboradi)
// Netlify CLI bilan ham ishlash mumkin: `netlify dev` (haqiqiy Netlify Database bilan).
// =====================================================================
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { createApp } from '../server/app'
import { pgliteDb, TEMPORAL_PARSERS } from '../server/db'
import { memoryStore } from '../server/files'

const PORT = Number(process.env.API_PORT ?? 8788)
const DATA = process.env.PGLITE_DIR ?? join(process.cwd(), '.data', 'pglite')
const MIGRATIONS = join(process.cwd(), 'netlify', 'database', 'migrations')

async function main() {
  mkdirSync(DATA, { recursive: true })
  const pg = await PGlite.create({ dataDir: DATA, parsers: TEMPORAL_PARSERS })
  await pg.exec(`create table if not exists public._dev_migrations (name text primary key, applied_at timestamptz default now())`)
  const done = new Set((await pg.query<{ name: string }>('select name from public._dev_migrations')).rows.map((r) => r.name))
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue
    await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
    await pg.query('insert into public._dev_migrations (name) values ($1)', [file])
    console.log('migratsiya:', file)
  }

  const stores = { evidence: memoryStore(), media: memoryStore() }
  const app = createApp({
    db: async () => pgliteDb(pg),
    stores: () => stores,
    env: {
      appSecret: process.env.APP_SECRET ?? 'local-dev-secret-change-me-0123456789abcdef',
      secureCookies: false,
      bootstrapAdminEmail: process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@halol.local',
      aiApiKey: process.env.AI_API_KEY,
    },
  })

  createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = []
      for await (const c of req) chunks.push(c as Buffer)
      const host = req.headers['x-forwarded-host'] ?? req.headers.host ?? `localhost:${PORT}`
      const proto = req.headers['x-forwarded-proto'] ?? 'http'
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
      const request = new Request(`${proto}://${host}${req.url}`, {
        method: req.method,
        headers,
        body: ['GET', 'HEAD'].includes(req.method ?? 'GET') ? undefined : Buffer.concat(chunks),
      })
      const response = await app(request, { ip: req.socket.remoteAddress ?? 'local' })
      res.statusCode = response.status
      response.headers.forEach((v, k) => res.setHeader(k, v))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch (e) {
      console.error(e)
      res.statusCode = 500
      res.end('{"error":"generic"}')
    }
  }).listen(PORT, () => console.log(`API: http://localhost:${PORT}  (baza: ${DATA})`))
}

main()
