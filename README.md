# HALOL TA’LIM — akademik halollik platformasi

O‘zbekiston yoshlar ittifoqi Qarshi davlat texnika universiteti boshlang‘ich tashkiloti tashabbusi.

Platforma maxfiy murojaatlar, talabalar so‘rovnomalari, akademik halollik viktorinasi, ta’limiy kutubxona, yangiliklar va administrator panelidan iborat. Sayt, server va ma’lumotlar bazasi **bitta Netlify loyihasida** ishlaydi:

- **Sayt:** React + TypeScript + Vite (statik fayllar)
- **Server:** Netlify Functions (`/api/*`) — barcha ruxsat tekshiruvlari shu yerda va bazada
- **Ma’lumotlar bazasi:** Netlify Database (PostgreSQL), migratsiyalar har deployda avtomatik qo‘llanadi
- **Fayllar:** Netlify Blobs (dalillar — yopiq, media — ochiq)

Supabase yoki boshqa tashqi xizmat kerak emas.

---

## Mundarija

1. [Netlify’ga joylashtirish](#1-netlifyga-joylashtirish)
2. [Muhit o‘zgaruvchilari](#2-muhit-ozgaruvchilari)
3. [Birinchi administrator](#3-birinchi-administrator)
4. [Parolni unutgan foydalanuvchilar](#4-parolni-unutgan-foydalanuvchilar)
5. [Lokal ishga tushirish](#5-lokal-ishga-tushirish)
6. [Tuzilma](#6-tuzilma)
7. [Ma’lumotlar bazasi va migratsiyalar](#7-malumotlar-bazasi-va-migratsiyalar)
8. [Testlar](#8-testlar)
9. [Xavfsizlik modeli](#9-xavfsizlik-modeli)
10. [Zaxira nusxa](#10-zaxira-nusxa)
11. [Huquqiy eslatmalar](#11-huquqiy-eslatmalar)
12. [Cheklovlar](#12-cheklovlar)

---

## 1. Netlify’ga joylashtirish

> Server va baza bo‘lgani uchun sayt **“drag & drop” orqali joylanmaydi** — Netlify loyihani o‘zi yig‘ishi (build) kerak. Ikki yo‘l bor.

### A. GitHub orqali (tavsiya etiladi)

1. Loyiha papkasini GitHub’dagi yangi **private** repozitoriyga yuklang (`.env` va `.data` yuklanmaydi — `.gitignore` da).
2. [app.netlify.com](https://app.netlify.com) → **Add new project → Import an existing project → GitHub** → repozitoriyni tanlang.
3. Build sozlamalari `netlify.toml` dan avtomatik olinadi (`npm run build`, `dist`). O‘zgartirmang.
4. **Deploy** dan oldin (yoki keyin) **Project configuration → Environment variables** bo‘limida [2-bo‘limdagi](#2-muhit-ozgaruvchilari) o‘zgaruvchilarni kiriting.
5. Deploy tugagach, Netlify Database avtomatik yaratiladi va `netlify/database/migrations/` dagi migratsiyalar qo‘llanadi. Bu `@netlify/database` paketi loyihada borligi sababli ishlaydi.
6. Muhit o‘zgaruvchilarini deploydan keyin kiritgan bo‘lsangiz: **Deploys → Trigger deploy → Deploy site**.

### B. Netlify CLI orqali

```bash
npm install
npx netlify login
npx netlify init                       # yangi loyiha yaratadi yoki mavjudiga ulaydi
npx netlify env:set APP_SECRET "$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
npx netlify env:set BOOTSTRAP_ADMIN_EMAIL "sizning@pochtangiz.uz"
npx netlify deploy --build --prod
```

Tekshirish: `https://<sayt>.netlify.app/api/health` → `{"ok":true}`.

**Eslatma:** Netlify Database faqat kreditga asoslangan tariflarda mavjud va kreditlarni sarflaydi (hisob → **Billing** bo‘limida kuzating).

## 2. Muhit o‘zgaruvchilari

| O‘zgaruvchi | Majburiy | Tavsif |
|---|---|---|
| `APP_SECRET` | **ha** | Kamida 32 belgili tasodifiy qator. Undan sessiya, “ismsiz” murojaat identifikatori (HMAC) va autentifikator kalitlarini shifrlash kalitlari hosil qilinadi. **Bir marta o‘rnating va o‘zgartirmang** — o‘zgarsa, ismsiz murojaatlar egalari ularni kabinetda ko‘ra olmaydi va xodimlar autentifikatorni qayta ulashi kerak bo‘ladi. |
| `BOOTSTRAP_ADMIN_EMAIL` | tavsiya | Birinchi super administratorning e-pochtasi (3-bo‘lim). |
| `AI_API_KEY` | yo‘q | HALOL AI uchun Anthropic API kaliti. Bo‘lmasa, yordamchi FAQ asosida javob beradi. |
| `AI_MODEL`, `AI_API_URL` | yo‘q | AI modelini/manzilini almashtirish uchun. |

`NETLIFY_DB_URL` ni Netlify o‘zi beradi — qo‘lda kiritmang. Hech qanday maxfiy kalit brauzer kodiga tushmaydi.

## 3. Birinchi administrator

Administrator paroli kodda yo‘q. Tartib:

1. `BOOTSTRAP_ADMIN_EMAIL` ga o‘z pochtangizni yozing va deploy qiling.
2. Saytda shu pochta bilan **ro‘yxatdan o‘ting** (yoki allaqachon ro‘yxatdan o‘tgan bo‘lsangiz — kiring). Tizimda hali `super_admin` bo‘lmasa, sizga avtomatik beriladi (bu audit jurnaliga yoziladi). Ikkinchi marta ishlamaydi.
3. `/admin` ga kiring → telefoningizda **Google Authenticator** (yoki Microsoft Authenticator) bilan QR kodni skanerlang → 6 xonali kodni kiriting. Xodimlar uchun bu har kirishda majburiy.
4. **Administratorlar** bo‘limida boshqa xodimlarga rollar bering (ular avval saytda ro‘yxatdan o‘tishi kerak).
5. `super_admin` murojaatlarni ko‘rmaydi (rollar ajratilgan). Murojaatlar bilan ishlash uchun o‘zingizga yoki boshqa xodimga `university_admin` / `case_reviewer` rolini bering.

Rollar: `student`, `case_reviewer`, `university_admin`, `privacy_officer`, `youth_coordinator`, `super_admin`. Ruxsatlar **Administratorlar** bo‘limidagi jadvalda ko‘rinadi.

## 4. Parolni unutgan foydalanuvchilar

Elektron pochta xizmati ulanmagan, shuning uchun ro‘yxatdan o‘tishda pochta tasdiqlanmaydi va parol pochta orqali tiklanmaydi:

1. Talaba mas’ul xodimga murojaat qiladi (shaxsini talabalik guvohnomasi bilan tasdiqlaydi).
2. `users.manage` huquqi bor xodim **Talabalar** bo‘limida **Parol tiklash havolasi** tugmasini bosadi.
3. 24 soat amal qiladigan bir martalik havola chiqadi — uni faqat talabaning o‘ziga beradi.
4. Talaba havolani ochib yangi parol o‘rnatadi; uning boshqa barcha sessiyalari yopiladi.

Xodim (talaba bo‘lmagan) hisobi uchun havolani faqat `super_admin` yarata oladi. Har bir havola audit jurnaliga yoziladi.

Kelajakda pochta xizmati (masalan, universitet SMTP) ulansa, pochtani tasdiqlash va o‘zi tiklash funksiyasini qo‘shish mumkin.

## 5. Lokal ishga tushirish

Node.js 20+ kerak.

```bash
npm install
npm run dev:api     # 1-terminal: server + lokal PostgreSQL (PGlite, .data/pglite papkasida)
npm run dev         # 2-terminal: sayt — http://localhost:5173
```

Lokal rejimda birinchi administrator pochtasi — `admin@halol.local` (`BOOTSTRAP_ADMIN_EMAIL` bilan o‘zgartirish mumkin). Bazani tozalash: `.data` papkasini o‘chiring.

Haqiqiy Netlify muhitiga yaqin sinov uchun: `npx netlify dev` (lokal Netlify Database bilan).

## 6. Tuzilma

```
src/                         Sayt (React)
  lib/api.ts                 Server API mijozi (cookie sessiya, so‘rovlar)
  hooks/useAuth.tsx          Sessiya, profil, huquqlar
server/                      Server kodi (Netlify Functions ichida ishlaydi)
  app.ts                     Marshrutlar: har so‘rov — bitta tranzaksiya
  auth.ts                    Ro‘yxat, kirish, sessiya, TOTP (MFA), parol tiklash havolalari
  query.ts + policies.ts     Jadvallarga kirish qoidalari (oq ro‘yxat, parametrlangan SQL)
  rpc.ts                     Ruxsat etilgan SQL funksiyalari ro‘yxati
  files.ts                   Dalillar (yopiq) va media (ochiq) — Netlify Blobs
  ai.ts                      HALOL AI (faqat ommaviy FAQ’ni o‘qiydi)
netlify/functions/api.mts    /api/* va /media/* uchun funksiya
netlify/functions/retention.mts  Kunlik tozalash (saqlash muddati, eski sessiyalar)
netlify/database/migrations/ Baza sxemasi, funksiyalar, ma’lumotnomalar, boshlang‘ich kontent
tests/api/                   Xavfsizlik testlari (haqiqiy PostgreSQL — PGlite)
public/brand/                Asl logotiplar (o‘zgartirilmagan)
public/_headers, _redirects  CSP, HSTS va SPA yo‘naltirish
```

## 7. Ma’lumotlar bazasi va migratsiyalar

- `20261208000001_schema.sql` — jadvallar, o‘z `auth` sxemasi (foydalanuvchilar, sessiyalar, TOTP, cheklovlar)
- `…02_security.sql` — ruxsat yordamchilari (`private.has_permission` va h.k.)
- `…03_functions.sql` — biznes mantiq (murojaatlar, so‘rovnomalar, viktorina, statistika, audit)
- `…04_reference_data.sql` — rollar, ruxsatlar, universitet, toifalar, sozlamalar
- `…05_content.sql` — 4 ta so‘rovnoma, viktorina, 10 ta maqola, huquqiy sahifalar loyihalari, FAQ
- `…06_kstu_structure.sql` — QarDTU’ning 7 ta fakulteti va 62 ta bakalavriat yo‘nalishi, bog‘lanish ma’lumotlari (manba: kstu.uz, 2026-yil dekabr). Saytdagi ba’zi takroriy kodlar shundayligicha olingan — admin panelda tekshiring

**Qo‘llangan migratsiyani tahrirlamang yoki o‘chirmang** — Netlify ularning nazorat yig‘indisini tekshiradi va keyingi deploy to‘xtaydi. O‘zgartirish kerak bo‘lsa, yangi fayl qo‘shing (masalan `20270115000001_yangi_ustun.sql`).

Guruhlar admin panelda (**Guruhlar**) kiritiladi; yo‘nalishlarni **Ta’lim yo‘nalishlari** bo‘limida tahrirlash mumkin. Fakultetda yo‘nalish bo‘lmasa, talaba yo‘nalishsiz ro‘yxatdan o‘ta oladi.

## 8. Testlar

```bash
npm test            # barcha testlar
npm run test:api    # server xavfsizlik testlari
npm run typecheck   # sayt va server turlari
```

Server testlari barcha migratsiyalarni haqiqiy PostgreSQL’da (PGlite) ishga tushirib, HTTP so‘rovlar orqali tekshiradi: ro‘yxat va kirish cheklovlari, MFA (takroriy kodni rad etish bilan), CSRF, oq ro‘yxatdan tashqari jadval/funksiyalar, SQL injection, murojaat–shaxs ajratilishi, ismsiz rejim, Privacy Officer, qaror talablari, dalillarni bo‘laklab yuklash va ko‘rish huquqi, so‘rovnoma anonimligi va kichik namunani yashirish, viktorina javoblarining yashirinligi, parol tiklash havolasi, media yuklash, oxirgi super adminni himoyalash.

## 9. Xavfsizlik modeli

- **Brauzer bazaga to‘g‘ridan-to‘g‘ri ulanmaydi.** Har bir so‘rov serverda: sessiya → foydalanuvchi konteksti → oq ro‘yxatdagi jadval/funksiya → ruxsat SQL’da tekshiriladi (`private.has_permission`: rol + faol hisob + xodimlar uchun **MFA**).
- **Sessiya:** tasodifiy token faqat `HttpOnly; Secure; SameSite=Lax` cookie’da (`__Host-` prefiksi), bazada SHA-256 xeshi. 7 kun. “Barcha qurilmalardan chiqish” mavjud.
- **Parollar:** scrypt (N=32768), kamida 10 belgi, katta/kichik harf va raqam. Kirish: pochta bo‘yicha 5 xato → 15 daqiqa blok, IP bo‘yicha qo‘shimcha cheklov; mavjud bo‘lmagan pochta ham bir xil javob va vaqt oladi.
- **MFA:** TOTP (RFC 6238), sir kalit bazada AES-256-GCM bilan shifrlangan, bir kodni qayta ishlatib bo‘lmaydi, 5 noto‘g‘ri urinishdan keyin vaqtinchalik blok.
- **CSRF:** cookie `SameSite=Lax` + holatni o‘zgartiruvchi so‘rovlarda `Origin`/`Sec-Fetch-Site` tekshiruvi.
- **SQL injection:** barcha qiymatlar `$n` parametr; jadval va ustun nomlari faqat oq ro‘yxatdan.
- **Murojaat ↔ shaxs ajratilgan:** `complaints` jadvalida foydalanuvchi identifikatori yo‘q; bog‘lanish `complaint_identity_links` da, API’da umuman ochilmaydi.
  - *Maxfiy:* `user_id` saqlanadi; faqat Privacy Officer yozma asos bilan ko‘radi, har bir ko‘rish audit qilinadi va murojaatchiga soni ko‘rsatiladi.
  - *Shaxsi ko‘rsatilmagan:* `user_id` o‘rniga `HMAC-SHA256(user_id, APP_SECRET’dan olingan kalit)`; kalit bazada saqlanmaydi.
- **Murojaatchi xabarlarida** va murojaat yuborish auditida yuboruvchi yozilmaydi.
- **So‘rovnomalar:** kim qatnashgani va javoblar bog‘lanmagan, vaqt kun aniqligida; natijalar ovozdan keyin ochiladi; `min_group_size` dan kam bo‘lsa yashiriladi.
- **Dalillar:** ommaviy havola yo‘q; har bir ko‘rish ruxsat bilan va audit jurnaliga; fayl nomi almashtiriladi, rasm EXIF’i brauzerda tozalanadi, fayl imzosi (magic bytes) tekshiriladi; 4 MB lik bo‘laklarda yuklanadi (50 MB gacha).
- **Audit:** shaxsiy ma’lumotlarni ko‘rish, eksport, rol, sozlama, parol tiklash havolasi — hammasi yoziladi; jurnalni o‘zgartirib/o‘chirib bo‘lmaydi.
- **XSS:** Markdown xom HTML’siz, qattiq CSP (`connect-src 'self'`, tashqi skriptlar yo‘q). Reklama trekerlari, session replay va tashqi analytics yo‘q; shriftlar o‘z serverdan.

## 10. Zaxira nusxa

Netlify Database Postgres’ga asoslangan. Muntazam zaxira nusxa uchun Netlify panelidagi ma’lumotlar bazasi bo‘limidan ulanish satrini olib, xavfsiz kompyuterdan:

```bash
pg_dump "$NETLIFY_DB_URL" --format=custom --file=halol-$(date +%F).dump
```

Faylni shifrlangan holda saqlang (unda shaxsiy ma’lumotlar bor). Tiklash: `pg_restore --clean --dbname "<ulanish satri>" halol-YYYY-MM-DD.dump`.

Dalil fayllari Netlify Blobs’da (`evidence` ombori) saqlanadi; kerak bo‘lsa `npx netlify blobs:list evidence` bilan ko‘rish mumkin.

## 11. Huquqiy eslatmalar

- Ma’lumotlar “Shaxsga doir ma’lumotlar to‘g‘risida”gi Qonun (O‘RQ-547) asosida qayta ishlanadi. Ishga tushirishdan oldin universitet operator sifatidagi majburiyatlarni (shu jumladan ma’lumotlar bazasini davlat reyestrida ro‘yxatdan o‘tkazish zarurligini) yuristlar bilan aniqlashtirishi kerak.
- 2026-yil 27-martdan kuchga kirgan o‘zgartirishlarga (O‘RQ-1125) ko‘ra, majburiy mahalliy saqlash biometrik va genetik ma’lumotlarga tegishli; boshqa ma’lumotlar belgilangan shartlarda (masalan, himoya darajasi yetarli deb tan olingan davlatda) xorijda saqlanishi mumkin. Platforma biometrik ma’lumot yig‘maydi, lekin Netlify Database serveri joylashgan davlat shartlarga mosligini yuristlar tasdiqlashi kerak.
- Huquqiy sahifalar **loyiha** holatida keladi va saytda “Loyiha — tasdiqlanmagan” belgisi bilan ko‘rinadi. Universitet ularni **Admin → Sahifalar va FAQ** da tahrirlab, tasdiqlaydi.

## 12. Cheklovlar

- Elektron pochta xizmati yo‘q: ro‘yxatdan o‘tishda pochta tasdiqlanmaydi, status xabarlari faqat kabinetda (bildirishnomalar har 30 soniyada yangilanadi).
- Antivirus tekshiruvi yo‘q — fayl turi, hajmi va imzosi tekshiriladi (holati “Antivirus sozlanmagan” deb ko‘rsatiladi).
- PDF eksport va sertifikat lotin yozuvida.
- Kontent (maqolalar, so‘rovnomalar) o‘zbek tilida; interfeys uch tilda.
