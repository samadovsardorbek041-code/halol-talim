// Barcha /api/* va /media/* so‘rovlari shu funksiyaga keladi
import type { Config, Context } from '@netlify/functions'
import { createApp } from '../../server/app'
import { netlifyDb, netlifyEnv, netlifyStores } from '../../server/netlify'

const app = createApp({ db: netlifyDb, stores: netlifyStores, env: netlifyEnv() })

export default async (req: Request, context: Context) => app(req, { ip: context.ip })

export const config: Config = {
  path: ['/api/*', '/media/*'],
}
