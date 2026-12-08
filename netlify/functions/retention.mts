// Kuniga bir marta: saqlash muddati o‘tgan murojaatlar va dalillarni o‘chirish, eski sessiyalarni tozalash
import type { Config } from '@netlify/functions'
import { runRetention } from '../../server/app'
import { netlifyDb, netlifyStores } from '../../server/netlify'

export default async () => {
  const result = await runRetention(await netlifyDb(), netlifyStores())
  console.log('retention', JSON.stringify(result))
}

export const config: Config = {
  schedule: '@daily',
}
