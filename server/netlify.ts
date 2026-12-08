// Netlify muhitiga bog‘liq qismlar: ma’lumotlar bazasi, Blobs va muhit o‘zgaruvchilari
import { getStore } from '@netlify/blobs'
import { netlifyDb } from './db'
import type { AppEnv } from './auth'
import type { BlobStore, Stores } from './files'

export function netlifyEnv(): AppEnv {
  const e = process.env
  return {
    appSecret: e.APP_SECRET ?? '',
    secureCookies: e.NETLIFY_DEV !== 'true' && e.CONTEXT !== 'dev',
    bootstrapAdminEmail: e.BOOTSTRAP_ADMIN_EMAIL,
    aiApiKey: e.AI_API_KEY,
    aiModel: e.AI_MODEL,
    aiApiUrl: e.AI_API_URL,
  }
}

let stores: Stores | null = null
export function netlifyStores(): Stores {
  if (!stores) {
    stores = {
      evidence: getStore({ name: 'evidence', consistency: 'strong' }) as unknown as BlobStore,
      media: getStore({ name: 'media', consistency: 'strong' }) as unknown as BlobStore,
    }
  }
  return stores
}

export { netlifyDb }
