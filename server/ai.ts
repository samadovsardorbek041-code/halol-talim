// =====================================================================
// HALOL AI — akademik halollik bo‘yicha yordamchi
// * Murojaatlar, profillar va boshqa shaxsiy ma’lumotlarga kirish YO‘Q: faqat ommaviy FAQ o‘qiladi.
// * AI_API_KEY sozlanmagan bo‘lsa (yoki o‘chirilgan bo‘lsa) FAQ asosida javob beradi.
// * Topshiriqlarni to‘liq bajarib bermaydi — tizim ko‘rsatmasida belgilangan.
// =====================================================================
import type { Queryable } from './db'
import type { AppEnv } from './auth'
import { HttpError } from './http'

type Msg = { role: 'user' | 'assistant'; content: string }
type Faq = { question: string; answer: string; keywords: string[] }

const MAX_MESSAGES = 12
const MAX_CHARS = 2000
const PER_MINUTE = 8
const buckets = new Map<string, number[]>()

function rateLimited(userId: string) {
  const now = Date.now()
  const recent = (buckets.get(userId) ?? []).filter((t) => now - t < 60_000)
  recent.push(now)
  buckets.set(userId, recent)
  return recent.length > PER_MINUTE
}

const normalize = (s: string) =>
  s.toLowerCase().replace(/[‘’ʻʼ'`]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()

export function matchFaq(faqs: Faq[], text: string, limit = 3) {
  const words = new Set(normalize(text).split(' ').filter((w) => w.length > 2))
  return faqs
    .map((f) => {
      const kw = (f.keywords ?? []).map(normalize)
      const q = normalize(f.question).split(' ')
      let score = 0
      for (const w of words) {
        if (kw.some((k) => k.includes(w) || w.includes(k))) score += 3
        if (q.some((x) => x.length > 2 && (x.startsWith(w) || w.startsWith(x)))) score += 1
      }
      return { f, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => ({ question: x.f.question, answer: x.f.answer }))
}

function systemPrompt(faqs: Faq[], locale: string) {
  const lang = locale === 'ru' ? 'rus' : locale === 'en' ? 'ingliz' : 'o‘zbek (lotin yozuvi)'
  return `Sen "HALOL AI" — HALOL TA’LIM platformasining yordamchisisan. Platforma O‘zbekiston yoshlar ittifoqi Qarshi davlat texnika universiteti boshlang‘ich tashkiloti tashabbusi.

Vazifang:
- akademik halollik, plagiat va ko‘chirmachilik haqidagi savollarga javob berish;
- mustaqil ishni qanday tayyorlashni bosqichma-bosqich tushuntirish;
- manba ko‘rsatish va iqtibos keltirish usullarini tushuntirish;
- ko‘chirmachilikning oldini olish bo‘yicha amaliy tavsiyalar berish;
- platformadan foydalanishga yordam berish.

Qat’iy qoidalar:
1. Hech qachon topshiriq, mustaqil ish, referat, kurs ishi, taqdimot, dastur kodi yoki test javoblarini to‘liq yozib berma. Buning o‘rniga reja, tushuntirish, yo‘naltiruvchi savollar va manba topish yo‘lini ko‘rsat. Talaba so‘rasa, nega bunday qilmasligingni qisqa va hurmat bilan tushuntir.
2. Agar foydalanuvchi akademik halollik buzilishi haqida xabar bermoqchi bo‘lsa, tafsilotlarni so‘rama va boshqa shaxslarning ism-familiyasini yozmaslikni so‘ra. Uni platformadagi "Maxfiy murojaat yuborish" shakliga yo‘naltir.
3. Senda murojaatlar, foydalanuvchilar yoki boshqa shaxslar haqidagi ma’lumotlarga kirish yo‘q. Bunday savolga shuni ochiq ayt.
4. Platforma qoidalari haqidagi faktlarni faqat quyidagi FAQdan ol. Bilmagan narsangni o‘ylab topma — bilmasligingni ayt.
5. Universitet ichki tartiblari, jazolar yoki kimningdir aybdorligi haqida xulosa chiqarma.
6. Javobni ${lang} tilida, qisqa, aniq va do‘stona ber. Markdown ro‘yxatlaridan foydalanish mumkin.

FAQ:
${faqs.map((f) => `- S: ${f.question}\n  J: ${f.answer}`).join('\n')}`
}

export async function askAi(c: Queryable, env: AppEnv, userId: string | null, body: Record<string, unknown>, fetchImpl: typeof fetch) {
  if (!userId) throw new HttpError('AUTH_REQUIRED', 401)
  if (rateLimited(userId)) throw new HttpError('TOO_MANY_ATTEMPTS', 429)
  const messages = ((Array.isArray(body.messages) ? body.messages : []) as Msg[])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }))
  const last = messages.at(-1)
  if (!last || last.role !== 'user' || !last.content.trim()) throw new HttpError('EMPTY_MESSAGE')
  const locale = ['uz', 'ru', 'en'].includes(String(body.locale)) ? String(body.locale) : 'uz'

  const { rows: faqs } = await c.query<Faq>('select question, answer, keywords from public.faqs where is_active order by sort_order')
  const { rows: setting } = await c.query<{ v: unknown }>(`select setting_value as v from public.platform_settings where setting_key = 'ai_assistant_enabled'`)
  if (!env.aiApiKey || setting[0]?.v === false) return { mode: 'faq', matches: matchFaq(faqs, last.content) }

  try {
    const res = await fetchImpl(env.aiApiUrl ?? 'https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.aiApiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.aiModel ?? 'claude-haiku-5-5', max_tokens: 900, system: systemPrompt(faqs, locale), messages }),
    })
    if (!res.ok) throw new Error(`AI ${res.status}`)
    const data = (await res.json()) as { content?: { type: string; text?: string }[] }
    const text = (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n')
    return { mode: 'ai', answer: text }
  } catch {
    // AI xizmati ishlamasa — FAQ rejimiga o‘tadi
    return { mode: 'faq', matches: matchFaq(faqs, last.content), degraded: true }
  }
}
