-- =====================================================================
-- HALOL TA’LIM — boshlang‘ich kontent (production uchun ham yaroqli)
-- So‘rovnomalar, "Akademik halollik bilimdoni" viktorinasi, kutubxona maqolalari,
-- huquqiy sahifalar loyihalari va FAQ.
-- Demo ma’lumotlar alohida: supabase/seed/demo.sql (faqat lokal ishlab chiqish uchun).
-- =====================================================================

-- Yordamchi: savol va variantlarni qo‘shish
create or replace function pg_temp.add_question(
  _survey uuid, _order int, _text text, _type text, _required boolean, _sensitive boolean,
  _key text, _settings jsonb, _options text[], _help text default null)
returns uuid language plpgsql as $$
declare v_q uuid; i int;
begin
  insert into public.survey_questions (survey_id, question_text, help_text, question_type, display_order,
    is_required, is_sensitive, analytics_key, settings)
  values (_survey, _text, _help, _type, _order, _required, _sensitive, _key, coalesce(_settings, '{}'::jsonb))
  returning id into v_q;
  if _options is not null then
    for i in 1..cardinality(_options) loop
      insert into public.survey_options (question_id, option_text, display_order)
      values (v_q, _options[i], i);
    end loop;
  end if;
  -- Nozik savollarda "Javob berishni istamayman" varianti
  if _sensitive and _type in ('single', 'multiple', 'yes_no', 'scenario') then
    insert into public.survey_options (question_id, option_text, display_order, is_decline)
    values (v_q, 'Javob berishni istamayman', 99, true);
  end if;
  return v_q;
end $$;

do $$
declare s1 uuid; s2 uuid; s3 uuid; s4 uuid;
begin
  if exists (select 1 from public.surveys where title = 'Universitetda akademik halollik') then
    return;
  end if;

  -- 1-so‘rovnoma ---------------------------------------------------------
  insert into public.surveys (title, description, status, start_date, end_date, results_published)
  values ('Universitetda akademik halollik',
          'Mustaqil ishlarni pul evaziga tayyorlatish qanchalik keng tarqalgani va uning sabablari haqida fikringizni bildiring. Javoblaringiz profilingizga bog‘lanmagan holda saqlanadi.',
          'draft', now(), now() + interval '120 days', false)
  returning id into s1;

  perform pg_temp.add_question(s1, 1,
    'Sizningcha, talabalar orasida mustaqil ishlarni pul evaziga tayyorlatish qanchalik keng tarqalgan?',
    'single', true, true, 'prevalence', null,
    array['Juda keng tarqalgan', 'Ancha uchraydi', 'Kam uchraydi', 'Umuman uchramaydi', 'Bilmayman']);
  perform pg_temp.add_question(s1, 2,
    'Bunday xizmatlar mavjudligini bevosita kuzatganmisiz?',
    'yes_no', true, true, 'witnessed', null, array['Ha', 'Yo‘q']);
  perform pg_temp.add_question(s1, 3,
    'Sizningcha, talabalar nima sababdan mustaqil ishlarini boshqa shaxslarga tayyorlatishadi?',
    'multiple', true, false, 'cheating_reasons', '{"max_choices": 3}'::jsonb,
    array['Vaqt yetishmasligi', 'Mavzuni tushunmaslik', 'Topshiriqlar ko‘pligi', 'Yuqori baho olish istagi',
          'Bepul maslahat imkoniyati yo‘qligi', 'Boshqa sabablar']);
  perform pg_temp.add_question(s1, 4,
    'Mustaqil ishlarni individual himoya qilish ushbu muammoni kamaytiradimi?',
    'single', true, false, null, null, array['Ha, sezilarli kamaytiradi', 'Qisman kamaytiradi', 'Yo‘q', 'Bilmayman']);
  perform pg_temp.add_question(s1, 5,
    'Universitetda bepul akademik yordam markazi tashkil etilishini qo‘llab-quvvatlaysizmi?',
    'yes_no', true, false, 'help_center_support', null, array['Ha', 'Yo‘q']);

  -- 2-so‘rovnoma ---------------------------------------------------------
  insert into public.surveys (title, description, status, start_date, end_date)
  values ('Bilim uchunmi yoki baho uchunmi?',
          'O‘qishdagi ustuvorliklaringiz va mustaqil topshiriqlarni baholash tizimi haqidagi fikrlaringiz.',
          'draft', now(), now() + interval '120 days')
  returning id into s2;

  perform pg_temp.add_question(s2, 1,
    'Siz uchun yuqori baho muhimmi yoki chuqur bilim?',
    'slider', true, false, 'grade_vs_knowledge',
    '{"min": 0, "max": 100, "step": 5, "min_label": "Yuqori baho", "max_label": "Chuqur bilim"}'::jsonb, null,
    'Slayderni o‘zingizga yaqin tomonga suring.');
  perform pg_temp.add_question(s2, 2,
    'Tayyor ish sotib olish boshqa talabalarga nisbatan adolatsizlik deb hisoblaysizmi?',
    'single', true, true, 'fairness', null, array['Ha', 'Qisman', 'Yo‘q']);
  perform pg_temp.add_question(s2, 3,
    'O‘qituvchilarning mustaqil ishlarni tekshirish tizimidan qoniqasizmi?',
    'rating', true, true, 'review_satisfaction',
    '{"max": 5, "min_label": "Umuman qoniqmayman", "max_label": "To‘liq qoniqaman"}'::jsonb, null);
  perform pg_temp.add_question(s2, 4,
    'Mustaqil topshiriqlarning amaliy shaklda bo‘lishini xohlaysizmi?',
    'yes_no', true, false, null, null, array['Ha', 'Yo‘q']);
  perform pg_temp.add_question(s2, 5,
    'Guruhingizdagi talaba sizga tayyor referatni pulga taklif qildi. Siz qanday yo‘l tutasiz?',
    'scenario', true, true, 'scenario_offer', null,
    array['Rad etaman va mavzuni o‘zim o‘rganaman', 'Rad etaman va platforma orqali maxfiy murojaat yuboraman',
          'O‘ylab ko‘raman', 'Taklifni qabul qilaman']);
  perform pg_temp.add_question(s2, 6,
    'Qanday o‘zgarishlar talabalarning mustaqil ishlashiga yordam beradi?',
    'text', false, false, null, null, null, 'Ixtiyoriy. Ism-familiya yoki boshqa shaxsiy ma’lumot yozmang.');

  -- 3-so‘rovnoma ---------------------------------------------------------
  insert into public.surveys (title, description, status, start_date, end_date)
  values ('Ko‘chirmachilikka qarshi eng samarali yechim',
          'Qaysi choralar ko‘chirmachilikni eng ko‘p kamaytiradi? Ko‘pi bilan uchta yechimga ovoz bering.',
          'draft', now(), now() + interval '120 days')
  returning id into s3;

  perform pg_temp.add_question(s3, 1,
    'Ko‘chirmachilikka qarshi eng samarali yechim qaysi?',
    'multiple', true, false, 'solutions', '{"max_choices": 3}'::jsonb,
    array['Individual og‘zaki himoya', 'Har bir talabaga alohida topshiriq', 'Antiplagiat tizimi',
          'Bepul mentorlik markazi', 'Akademik halollik bo‘yicha seminarlar', 'Maxfiy murojaatlar platformasi',
          'Ishlarni bosqichma-bosqich topshirish']);

  -- 4-so‘rovnoma ---------------------------------------------------------
  insert into public.surveys (title, description, status, start_date, end_date)
  values ('Talabalar ishonchi',
          'Maxfiy murojaatlar tizimiga bo‘lgan ishonch va murojaatchilarni himoya qilish haqida.',
          'draft', now(), now() + interval '120 days')
  returning id into s4;

  perform pg_temp.add_question(s4, 1,
    'Maxfiy murojaatlar tizimidan foydalanishga tayyormisiz?',
    'single', true, true, 'readiness', null, array['Ha', 'Ehtimol', 'Yo‘q']);
  perform pg_temp.add_question(s4, 2,
    'Murojaatingiz xolis ko‘rib chiqilishiga qanchalik ishonasiz?',
    'rating', true, true, 'trust_level',
    '{"max": 5, "min_label": "Umuman ishonmayman", "max_label": "To‘liq ishonaman"}'::jsonb, null);
  perform pg_temp.add_question(s4, 3,
    'Murojaat qiluvchilarni himoya qilish mexanizmlari siz uchun qanchalik muhim?',
    'rating', true, false, 'protection_importance',
    '{"max": 5, "min_label": "Muhim emas", "max_label": "Juda muhim"}'::jsonb, null);
  perform pg_temp.add_question(s4, 4,
    'Qanday takliflaringiz bor?',
    'text', false, false, null, null, null, 'Ixtiyoriy. Ism-familiya yoki boshqa shaxsiy ma’lumot yozmang.');

  -- So‘rovnomalar faollashtiriladi (trigger talabalarga bildirishnoma yuboradi)
  update public.surveys set status = 'active' where id in (s1, s2, s3, s4);
end $$;

-- =====================================================================
-- Viktorina: "Akademik halollik bilimdoni"
-- =====================================================================
do $$
declare z uuid;
begin
  if exists (select 1 from public.quizzes where title = 'Akademik halollik bilimdoni') then
    return;
  end if;
  insert into public.quizzes (title, description, passing_score, badge_name, status)
  values ('Akademik halollik bilimdoni',
          '12 ta vaziyatli savol. Har bir javobdan keyin tushuntirish ko‘rsatiladi. 70% va undan yuqori natija uchun elektron sertifikat beriladi.',
          70, 'Akademik halollik bilimdoni', 'published')
  returning id into z;

  insert into public.quiz_questions (quiz_id, display_order, topic, question_text, answer_options, correct_answer, explanation) values
  (z, 1, 'cheating',
   'Do‘stingiz tayyor mustaqil ishini sizga berdi. Uni o‘z nomingizdan topshirish akademik halollikka mos keladimi?',
   '["Ha, agar do‘stim rozi bo‘lsa", "Ha, agar bir nechta jumlani o‘zgartirsam", "Yo‘q, bu boshqa shaxs mehnatini o‘zimniki qilib ko‘rsatish", "Faqat referat bo‘lsa mumkin"]',
   2, 'Muallifning roziligi ishni sizniki qilib qo‘ymaydi. Topshirilgan ish sizning bilim va mehnatingizni ko‘rsatishi kerak. Do‘stingiz ishidan namuna sifatida foydalanish mumkin, lekin topshiriladigan ishni o‘zingiz yozasiz.'),
  (z, 2, 'citation',
   'Internetdagi matndan manbasini ko‘rsatgan holda foydalanish mumkinmi?',
   '["Ha, iqtibos qoidalariga rioya qilib va manbani aniq ko‘rsatib", "Yo‘q, internetdan umuman foydalanib bo‘lmaydi", "Ha, manba ko‘rsatish shart emas", "Faqat ensiklopediyalardan mumkin"]',
   0, 'Internet manbalaridan foydalanish taqiqlanmagan. Muhimi — iqtibos qo‘shtirnoqda berilishi, manba to‘liq ko‘rsatilishi va ishning asosiy qismi sizning tahlilingizdan iborat bo‘lishi.'),
  (z, 3, 'integrity',
   'Boshqa talaba sizga mavzuni tushuntirib berdi. Bu ko‘chirmachilik hisoblanadimi?',
   '["Ha, har qanday yordam ko‘chirmachilik", "Faqat imtihon davrida ko‘chirmachilik", "Ha, agar keyin baho yaxshi chiqsa", "Yo‘q: tushuntirish o‘rganishga yordam beradi, ishni o‘zingiz yozsangiz bu halol"]',
   3, 'Birgalikda o‘rganish akademik halollikka zid emas. Chegara shundaki, topshiriladigan matn, yechim yoki kod siz tomondan mustaqil bajarilgan bo‘lishi kerak.'),
  (z, 4, 'ai',
   'Sun’iy intellekt yordamida olingan ma’lumotni tekshirmasdan topshirish to‘g‘rimi?',
   '["Ha, sun’iy intellekt har doim to‘g‘ri javob beradi", "Yo‘q: u xato qilishi mumkin, ma’lumot ishonchli manbalar bilan tekshiriladi va foydalanilgani ochiq ko‘rsatiladi", "Ha, agar o‘qituvchi sezmasa", "Faqat ingliz tilidagi javoblar bo‘lsa"]',
   1, 'Sun’iy intellekt mavjud bo‘lmagan manbalar va noto‘g‘ri faktlar "o‘ylab topishi" mumkin. Undan foydalanish fan qoidalariga mos bo‘lishi, natija tekshirilishi va foydalanilgani ko‘rsatilishi kerak.'),
  (z, 5, 'cheating',
   'Pullik akademik maslahat bilan tayyor ish sotib olish o‘rtasida qanday farq bor?',
   '["Hech qanday farq yo‘q", "Tayyor ish arzonroq, shuning uchun halolroq", "Maslahatda siz o‘rganasiz va ishni o‘zingiz bajarasiz; tayyor ish sotib olishda esa birovning mehnatini o‘zingizniki deb topshirasiz", "Maslahat taqiqlangan, sotib olish mumkin"]',
   2, 'Repetitor yoki maslahatchi sizga tushuntiradi, yo‘l ko‘rsatadi — ish sizniki bo‘lib qoladi. Tayyor ishni topshirish esa baholash tizimini aldash va boshqa talabalarga nisbatan adolatsizlikdir.'),
  (z, 6, 'citation',
   'Manbadagi fikrni o‘z so‘zlaringiz bilan qayta yozdingiz (parafraz). Manbani ko‘rsatish kerakmi?',
   '["Ha, chunki fikr muallifga tegishli", "Yo‘q, so‘zlar boshqa bo‘lgani uchun", "Faqat uzun parcha bo‘lsa", "Faqat kitobdan olingan bo‘lsa"]',
   0, 'Plagiat faqat so‘zma-so‘z nusxa emas. Boshqa muallifning g‘oyasi, xulosasi yoki ma’lumoti o‘z so‘zlaringiz bilan berilganda ham manba ko‘rsatiladi.'),
  (z, 7, 'plagiarism_types',
   'Oldingi semestrda yozgan o‘z ishingizni yangi fanga qayta topshirsangiz-chi?',
   '["Bu har doim mumkin, chunki ish meniki", "Faqat sarlavhani o‘zgartirsam mumkin", "Bu o‘z-o‘zini plagiat qilish hisoblanishi mumkin; o‘qituvchidan oldindan ruxsat olinadi", "Faqat boshqa o‘qituvchiga topshirsam mumkin"]',
   2, 'Bir ishni ikki marta baholatish "o‘z-o‘zini plagiat qilish" deyiladi. Avvalgi ishga tayanish mumkin, lekin buni ochiq aytish va o‘qituvchi ruxsatini olish kerak.'),
  (z, 8, 'integrity',
   'Guruh topshirig‘ida bir a’zo hech narsa qilmadi, lekin ismi ishda turibdi. Bu qanday holat?',
   '["Odatiy holat, hamma shunday qiladi", "Hissani noto‘g‘ri ko‘rsatish — bu ham akademik halollikka zid", "Faqat guruh sardori javobgar", "Bu plagiat emas, demak muammo yo‘q"]',
   1, 'Akademik halollik mualliflik va hissani to‘g‘ri ko‘rsatishni ham o‘z ichiga oladi. Har bir a’zoning qo‘shgan hissasi aniq bo‘lishi kerak.'),
  (z, 9, 'cheating',
   'Telegram guruhida "Referatlar arzon narxda" degan reklama ko‘rdingiz. Eng to‘g‘ri yo‘l qaysi?',
   '["Reklamani do‘stlarga ulashish", "Narxni tushirishni so‘rash", "E’tibor bermaslik, kerak bo‘lsa keyin buyurtma berish", "Xizmatdan foydalanmaslik; xohlasangiz, platforma orqali maxfiy murojaat yuborish"]',
   3, 'Pullik akademik xizmatlar reklamasi ham murojaat toifalaridan biri. Murojaat yuborish majburiy emas, lekin u muammoni tizimli hal qilishga yordam beradi.'),
  (z, 10, 'time_management',
   'Mustaqil ishni muddatdan oldin bosqichma-bosqich bajarishning asosiy foydasi nima?',
   '["Mavzu chuqurroq o‘rganiladi va oxirgi kungi bosim kamayadi — tayyor ish sotib olish vasvasasi ham kamayadi", "Hech qanday foydasi yo‘q", "Faqat o‘qituvchiga yoqish uchun kerak", "Ish hajmi uzunroq bo‘ladi"]',
   0, 'Ko‘p talabalar vaqt yetishmagani uchun tayyor ishga murojaat qiladi. Ishni kichik bosqichlarga bo‘lish bu xavfni kamaytiradi.'),
  (z, 11, 'sources',
   'Rasm yoki diagrammani boshqa manbadan oldingiz. Nima qilish kerak?',
   '["Hech narsa — rasm matn emas", "Faqat ranglarini o‘zgartirish", "Rasmni kichraytirib qo‘yish", "Rasm ostida manbasini ko‘rsatish"]',
   3, 'Rasm, jadval, diagramma va boshqa vizual materiallar ham mualliflik ob’ekti. Ular ostida manba ko‘rsatiladi.'),
  (z, 12, 'integrity',
   'Antiplagiat tizimi past foiz ko‘rsatdi, lekin ishni boshqa odam yozgan. Ish halolmi?',
   '["Ha, foiz past bo‘lsa bo‘ldi", "Ha, agar men uni o‘qib chiqqan bo‘lsam", "Yo‘q: halollik foiz bilan emas, ishni kim bajargani bilan o‘lchanadi", "Faqat kurs ishida muammo bo‘ladi"]',
   2, 'Antiplagiat tizimi faqat matn o‘xshashligini tekshiradi. Buyurtma asosida yozilgan ish "original" ko‘rinishi mumkin, lekin u baribir sizning ishingiz emas.');
end $$;

-- =====================================================================
-- Akademik halollik kutubxonasi
-- =====================================================================
insert into public.articles (title, slug, summary, category, content_type, reading_minutes, sort_order, status, content) values
('Akademik halollik nima?', 'akademik-halollik-nima',
 'Akademik halollik — bilim olishda rostgo‘ylik, mas’uliyat va boshqalar mehnatini hurmat qilish tamoyillari.',
 'integrity', 'article', 4, 1, 'published', $md$
Akademik halollik — o‘qish va ilmiy faoliyatda **rostgo‘ylik, adolat, mas’uliyat va hurmat** tamoyillariga amal qilishdir. Oddiy qilib aytganda: siz topshirgan har bir ish sizning haqiqiy bilimingiz va mehnatingizni ko‘rsatishi kerak.

## Nega bu muhim?

- **Baho bilimni o‘lchashi kerak.** Agar ishni boshqa odam bajargan bo‘lsa, baho hech narsani o‘lchamaydi.
- **Adolat.** Tayyor ish sotib olgan talaba o‘zi mehnat qilgan kursdoshidan ustunlikka ega bo‘lib qoladi.
- **Kelajak.** Muhandis, iqtisodchi yoki dasturchi sifatida ishlaganingizda, o‘rganmagan bilimingizni hech kim o‘rningizga qo‘llab bermaydi.
- **Diplom qadri.** Universitet diplomining ishonchliligi har bir bitiruvchining halolligiga bog‘liq.

## Akademik halollikning asosiy tamoyillari

1. **Rostgo‘ylik** — ma’lumotlarni o‘ylab topmaslik, natijalarni soxtalashtirmaslik.
2. **Mualliflikni hurmat qilish** — boshqalar g‘oyasi va matnidan foydalanganda manbani ko‘rsatish.
3. **Mustaqillik** — topshiriqni o‘zingiz bajarish, ruxsat etilmagan yordamdan foydalanmaslik.
4. **Mas’uliyat** — o‘z ishingiz uchun javobgar bo‘lish va xatolarni tan olish.

## Nimalar akademik halollikka zid?

Mustaqil ishni pul evaziga yozdirish, uyga vazifalarni sotish yoki sotib olish, manba ko‘rsatmasdan nusxa olish, imtihonda ko‘chirish, boshqa talabani tayyor ish sotib olishga majburlash va guruh ishida hissani noto‘g‘ri ko‘rsatish.

> Akademik halollik — taqiqlar ro‘yxati emas. Bu o‘zingizga va kelajakdagi kasbingizga bo‘lgan hurmat.
$md$),

('Ko‘chirmachilik nima va u nimaga olib keladi?', 'kochirmachilik-nima',
 'Ko‘chirmachilik turlari, uning talaba va jamoa uchun oqibatlari hamda undan qochish yo‘llari.',
 'cheating', 'article', 4, 2, 'published', $md$
**Ko‘chirmachilik** — boshqa shaxsning ishi, javobi yoki g‘oyasini o‘zingizniki sifatida taqdim etish yoki baholashda ruxsat etilmagan usullardan foydalanish.

## Ko‘p uchraydigan ko‘rinishlari

- Imtihon yoki nazorat ishida boshqa talabadan yoki shpargalkadan ko‘chirish.
- Mustaqil ish, referat, kurs ishini pul evaziga **tayyorlatish**.
- Tayyor uyga vazifalarni sotib olish yoki sotish.
- Internetdagi matnni manba ko‘rsatmasdan nusxalash.
- Boshqa talabaning ishini "namuna uchun" olib, o‘z nomidan topshirish.

## Oqibatlari

**Talaba uchun:** bilim bo‘shlig‘i keyingi fanlarda va ishda albatta seziladi; universitetning ichki tartibiga ko‘ra intizomiy choralar qo‘llanishi mumkin.

**Kursdoshlar uchun:** halol ishlagan talabalar adolatsiz baholanadi.

**Universitet uchun:** diplom va baholarning ishonchliligi pasayadi.

## Undan qanday qochish mumkin?

1. Topshiriqni olgan kuningiz uning hajmini baholang va reja tuzing.
2. Tushunmagan joyingizni o‘qituvchidan konsultatsiya soatlarida so‘rang.
3. Kursdoshlar bilan **birga o‘rganing**, lekin ishni alohida yozing.
4. Manbalardan foydalanganda darhol iqtibos qayd qilib boring.

Pullik xizmatlar reklamasini yoki bosim holatlarini ko‘rsangiz, platforma orqali **maxfiy murojaat** yuborishingiz mumkin.
$md$),

('Plagiatning turlari', 'plagiat-turlari',
 'To‘g‘ridan-to‘g‘ri nusxadan tortib o‘z-o‘zini plagiat qilishgacha — plagiatning asosiy turlari va misollar.',
 'plagiarism_types', 'article', 5, 3, 'published', $md$
Plagiat — boshqa muallifning matni, g‘oyasi, ma’lumoti yoki ishini manba ko‘rsatmasdan o‘zingizniki sifatida taqdim etish. U bir nechta ko‘rinishda uchraydi.

| Turi | Tavsif |
|---|---|
| To‘g‘ridan-to‘g‘ri nusxa | Matn so‘zma-so‘z ko‘chiriladi, qo‘shtirnoq va manba yo‘q. |
| Mozaik (aralash) plagiat | Turli manbalardan jumlalar olinib, bir-biriga ulanadi, ayrim so‘zlar almashtiriladi. |
| Parafraz plagiati | Fikr o‘z so‘zlar bilan qayta yoziladi, lekin manba ko‘rsatilmaydi. |
| Manbasiz g‘oya | Boshqa muallifning g‘oyasi yoki xulosasi o‘zingiznikidek beriladi. |
| O‘z-o‘zini plagiat qilish | Avval baholangan o‘z ishingiz ruxsatsiz qayta topshiriladi. |
| Buyurtma asosidagi ish | Ishni boshqa shaxs yozadi, talaba o‘z nomidan topshiradi. |
| Noto‘g‘ri iqtibos | Manba ko‘rsatiladi, lekin noto‘g‘ri yoki mavjud bo‘lmagan manba. |

## Muhim eslatma

Antiplagiat dasturi faqat **matn o‘xshashligini** aniqlaydi. Buyurtma asosida yozilgan ish past foiz ko‘rsatishi mumkin, lekin u baribir plagiat hisoblanadi — chunki muallif siz emassiz.

## Qanday himoyalanish mumkin?

- Har bir iqtibosni qo‘shtirnoqqa oling va manbasini yozing.
- Parafraz qilganda ham manbani ko‘rsating.
- Qoralama bosqichida manbalar ro‘yxatini yuritib boring.
- Avvalgi ishingizdan foydalanmoqchi bo‘lsangiz, o‘qituvchi bilan kelishing.
$md$),

('Mustaqil ish qanday tayyorlanadi?', 'mustaqil-ish-tayyorlash',
 'Mavzuni tanlashdan himoyagacha: mustaqil ishni o‘zingiz bajarish uchun amaliy bosqichlar.',
 'independent_work', 'article', 6, 4, 'published', $md$
Mustaqil ish — mavzuni chuqurroq o‘rganish va fikrlash ko‘nikmasini rivojlantirish uchun beriladi. Quyidagi bosqichlar ishni vaqtida va o‘zingiz bajarishga yordam beradi.

## 1. Topshiriqni tushuning
Talablarni o‘qing: hajm, format, muddat, baholash mezonlari. Tushunarsiz joy bo‘lsa, birinchi haftadayoq o‘qituvchidan so‘rang.

## 2. Mavzuni toraytiring
"Energetika" emas, "Qashqadaryo sharoitida quyosh panellari samaradorligi" kabi aniq savol qo‘ying.

## 3. Manbalarni toping
Darslik, kutubxona fondi, ilmiy maqolalar va rasmiy statistikadan foydalaning. Har bir manbani darhol qayd qiling.

## 4. Reja tuzing
Kirish, asosiy qism (2–4 bo‘lim), xulosa va manbalar ro‘yxati. Har bir bo‘lim uchun asosiy fikrni bitta jumlada yozing.

## 5. Qoralama yozing
Avval mazmunga e’tibor bering, uslubni keyin tuzatasiz. Iqtiboslarni manbasi bilan birga yozing.

## 6. Tahrir qiling
Mantiqiy izchillik, raqamlar, imlo va manbalarni tekshiring. Ishni ovoz chiqarib o‘qish xatolarni topishga yordam beradi.

## 7. Himoyaga tayyorlaning
Ishingizni 3 daqiqada tushuntira olasizmi? Agar ha — demak, ishni haqiqatan o‘zingiz bajargansiz.

> Maslahat: ishni muddatdan kamida bir hafta oldin boshlang. Vaqt bosimi — tayyor ish sotib olishning eng ko‘p uchraydigan sababi.
$md$),

('Manbalardan to‘g‘ri foydalanish', 'manbalardan-foydalanish',
 'Ishonchli manbani qanday tanlash, undan qanday foydalanish va qanday qayd qilish kerak.',
 'sources', 'article', 4, 5, 'published', $md$
Manbadan foydalanish — akademik ishning tabiiy qismi. Muhimi, manbalarni **to‘g‘ri tanlash** va **ochiq ko‘rsatish**.

## Ishonchli manba belgilari

- Muallif yoki tashkilot aniq ko‘rsatilgan.
- Nashr sanasi bor va ma’lumot eskirmagan.
- Dalillar va havolalar keltirilgan.
- Rasmiy, ilmiy yoki taqriz qilingan nashr.

Anonim forumlar, reklama sahifalari va "tayyor referatlar" saytlari ishonchli manba emas.

## Manbadan foydalanishning uch usuli

1. **Iqtibos** — so‘zma-so‘z keltirish, qo‘shtirnoq va manba bilan.
2. **Parafraz** — fikrni o‘z so‘zlaringiz bilan berish, manba bilan.
3. **Umumlashtirish** — katta matnning asosiy g‘oyasini qisqa berish, manba bilan.

Uchala holatda ham manba ko‘rsatiladi.

## Vizual materiallar

Rasm, jadval, diagramma va xaritalar ostida ham manba yoziladi. Agar diagrammani o‘zingiz chizgan bo‘lsangiz, lekin ma’lumot boshqa manbadan bo‘lsa — "Manba asosida muallif tomonidan tuzilgan" deb ko‘rsating.

## Foydali odat

Har bir manba uchun bitta qayd yuriting: muallif, sarlavha, yil, nashriyot yoki havola, sahifa. Bu ishning oxirida manbalar ro‘yxatini tuzishni ancha osonlashtiradi.
$md$),

('Iqtibos keltirish qoidalari', 'iqtibos-qoidalari',
 'Matn ichida va manbalar ro‘yxatida iqtibosni qanday rasmiylashtirish: umumiy qoidalar va namunalar.',
 'citation', 'article', 5, 6, 'published', $md$
Iqtibos keltirishning bir nechta uslubi bor (masalan, APA, GOST). Qaysi uslubdan foydalanishni o‘qituvchingiz yoki kafedra talablari belgilaydi. Asosiy qoidalar esa barchasida bir xil.

## Umumiy qoidalar

- So‘zma-so‘z olingan matn **qo‘shtirnoqda** beriladi.
- Matn ichida qisqa havola, ish oxirida to‘liq manba keltiriladi.
- Uzun iqtiboslardan qoching: iqtibos fikringizni qo‘llab-quvvatlasin, uning o‘rnini bosmasin.
- Matndagi har bir havola manbalar ro‘yxatida bo‘lishi va aksincha.

## Matn ichidagi havola (namuna shakllar)

- APA uslubida: *(Muallif, yil, s. 15)*
- Kvadrat qavsli uslubda: *[3, 15-b.]* — bu yerda 3 manbaning ro‘yxatdagi raqami.

## Manbalar ro‘yxati (namuna shakllar)

**Kitob:** Muallif F. I. Kitob nomi. — Shahar: Nashriyot, yil. — sahifalar soni.

**Maqola:** Muallif F. I. Maqola nomi // Jurnal nomi. — yil. — № raqam. — B. sahifalar.

**Veb-sahifa:** Tashkilot yoki muallif. Sahifa nomi [Elektron resurs]. — URL: havola (murojaat sanasi: kun.oy.yil).

> Yuqoridagi shakllar umumiy namuna. Aniq talablarni kafedrangizning uslubiy ko‘rsatmasidan tekshiring.

## Sun’iy intellektdan foydalanganingizni ko‘rsatish

Agar o‘qituvchi ruxsat bergan bo‘lsa va siz sun’iy intellekt vositasidan foydalangan bo‘lsangiz, qaysi vosita, qachon va qanday maqsadda ishlatilganini izohda yoki metodika qismida ochiq yozing.
$md$),

('Sun’iy intellektdan mas’uliyatli foydalanish', 'suniy-intellekt-masuliyat',
 'Sun’iy intellekt o‘rganishga yordam berishi mumkin — lekin u sizning o‘rningizga o‘rganmaydi.',
 'ai', 'article', 5, 7, 'published', $md$
Sun’iy intellekt (SI) vositalari matnni tushuntirish, g‘oya topish va xatolarni ko‘rsatishda foydali bo‘lishi mumkin. Lekin ulardan noto‘g‘ri foydalanish akademik halollikni buzadi.

## Mas’uliyatli foydalanish

- Murakkab mavzuni **tushuntirib berishni** so‘rash.
- O‘zingiz yozgan matndagi grammatik xatolarni ko‘rsatishni so‘rash.
- Mavzu bo‘yicha savollar tuzib, o‘zingizni sinash.
- Reja yoki tuzilma bo‘yicha fikr olish — keyin uni o‘zingiz rivojlantirish.

## Mas’uliyatsiz foydalanish

- Butun ishni SI ga yozdirib, o‘z nomingizdan topshirish.
- SI bergan faktlar va manbalarni tekshirmasdan ishlatish.
- O‘qituvchi taqiqlagan topshiriqda SI dan foydalanish.
- SI dan foydalanganingizni yashirish.

## SI xato qiladi

SI vositalari ishonchli ko‘rinadigan, lekin **mavjud bo‘lmagan manbalar, raqamlar va iqtiboslarni** "o‘ylab topishi" mumkin. Shuning uchun har bir faktni asl manbadan tekshiring.

## Oddiy qoida

O‘zingizdan so‘rang: "Bu ishni SI siz yordamida yozsa, men undan nimani o‘rgandim?" Agar javob "hech narsa" bo‘lsa — demak, foydalanish usulini o‘zgartirish kerak.

> Har bir fanda SI bo‘yicha qoidalar farq qilishi mumkin. Shubha bo‘lsa, o‘qituvchidan oldindan so‘rang.
$md$),

('Mustaqil fikrlashni rivojlantirish', 'mustaqil-fikrlash',
 'Tanqidiy fikrlash — tayyor javobni ko‘chirish o‘rniga savol berish, dalil izlash va xulosa chiqarish ko‘nikmasi.',
 'critical_thinking', 'article', 4, 8, 'published', $md$
Mustaqil fikrlash — ma’lumotni shunchaki qabul qilmasdan, uni tahlil qilish, solishtirish va o‘z xulosangizga kelish ko‘nikmasi. U mashq bilan rivojlanadi.

## Kundalik mashqlar

1. **"Nega?" deb so‘rang.** Har bir da’vo uchun dalil nima ekanini aniqlang.
2. **Qarama-qarshi fikrni toping.** Mavzu bo‘yicha kamida ikki xil nuqtai nazarni o‘qing.
3. **O‘z so‘zlaringiz bilan tushuntiring.** O‘qiganingizni do‘stingizga 2 daqiqada aytib bering.
4. **Xulosangizni yozing.** Qisqa bo‘lsa ham, "Men shunday deb hisoblayman, chunki..." shaklida.
5. **Xatoingizni qabul qiling.** Yangi dalil chiqsa, fikringizni o‘zgartirish — kuchsizlik emas.

## Mustaqil ish va fikrlash

Mustaqil ishning asl maqsadi aynan shu ko‘nikmani shakllantirish. Tayyor ish sotib olgan talaba bahoni olishi mumkin, lekin bu ko‘nikmadan mahrum bo‘ladi — u esa diplomdan keyin eng ko‘p kerak bo‘ladigan narsa.

## Guruhda fikrlash

Munozara, debat va o‘quv guruhlari mustaqil fikrlashni tez rivojlantiradi. Muhimi — har kim o‘z fikrini asoslab bersin va yakuniy ishni mustaqil yozsin.
$md$),

('Vaqtni to‘g‘ri boshqarish', 'vaqtni-boshqarish',
 'Topshiriqlar ko‘payganda ularni rejalashtirish va oxirgi kunga qoldirmaslik usullari.',
 'time_management', 'article', 4, 9, 'published', $md$
"Vaqtim yetmadi" — mustaqil ishni boshqaga tayyorlatishning eng ko‘p aytiladigan sababi. Vaqtni boshqarish bu muammoning oldini oladi.

## Semestr boshida

- Barcha fanlar bo‘yicha topshiriqlar va muddatlarni bitta kalendarga yozing.
- Bir haftaga to‘g‘ri keladigan muddatlarni oldindan belgilang.

## Har bir topshiriq uchun

1. Topshiriqni **kichik qadamlarga** bo‘ling: manba topish, reja, qoralama, tahrir.
2. Har bir qadamga alohida muddat qo‘ying.
3. Eng qiyin qismni kunning eng samarali vaqtiga qo‘ying.

## Samarali usullar

- **25 daqiqa ish + 5 daqiqa tanaffus** (Pomodoro usuli).
- Telefon bildirishnomalarini ish vaqtida o‘chirib qo‘yish.
- Haftada bir marta 15 daqiqa rejani ko‘rib chiqish.

## Agar baribir ulgurmasangiz

O‘qituvchiga **muddatdan oldin** murojaat qiling va vaziyatni tushuntiring. Muddatni uzaytirish yoki qisman topshirish imkoniyati bo‘lishi mumkin — bu har qanday holatda tayyor ish sotib olishdan yaxshiroq.
$md$),

('Bepul akademik yordam olish', 'bepul-akademik-yordam',
 'Qiyinchilikka duch kelganda pullik "tayyor ish" o‘rniga murojaat qilish mumkin bo‘lgan bepul yo‘llar.',
 'free_help', 'article', 3, 10, 'published', $md$
Mavzuni tushunmayapsizmi yoki vaqtingiz kammi? Yordam so‘rash — mutlaqo normal holat. Muhimi, to‘g‘ri yordamni tanlash.

## Qayerdan yordam olish mumkin?

- **O‘qituvchi konsultatsiyalari.** Ko‘pchilik o‘qituvchilarning konsultatsiya vaqti bor — undan foydalaning.
- **Universitet kutubxonasi.** Kutubxonachilar manba topishda yordam beradi.
- **Kursdoshlar bilan o‘quv guruhi.** Birga o‘rganing, lekin ishni alohida yozing.
- **Yuqori kurs talabalari.** Tajribali talabalar mavzuni tushuntirib berishi mumkin.
- **Ushbu platforma.** Kutubxona maqolalari, "Akademik halollik bilimdoni" viktorinasi va HALOL AI yordamchisi.
- **Ochiq onlayn kurslar.** Ko‘plab bepul video darslar mavjud.

## Yordam va tayyor ish o‘rtasidagi chegara

| Halol yordam | Akademik halollikka zid |
|---|---|
| Mavzuni tushuntirish | Ishni o‘rningizga yozish |
| Xatolarni ko‘rsatish | Xatolarni tuzatib, tayyor matn berish |
| Manba tavsiya qilish | Tayyor referat berish |
| Reja bo‘yicha maslahat | To‘liq tuzilma va matnni berish |

> Universitetda bepul akademik yordam markazi tashkil etilishi haqidagi fikringizni "Universitetda akademik halollik" so‘rovnomasida bildirishingiz mumkin.
$md$)
on conflict (slug) do nothing;

-- =====================================================================
-- Huquqiy sahifalar (LOYIHA — universitet mas’ullari tasdiqlashi kerak)
-- =====================================================================
insert into public.static_pages (slug, title, content) values
('maxfiylik-siyosati', 'Maxfiylik siyosati', $md$
> **Loyiha.** Ushbu matn platforma qanday ishlashini tavsiflaydi va universitetning vakolatli mas’ullari tomonidan ko‘rib chiqilib, tasdiqlanishi kerak.

## 1. Kim ma’lumotlarni qayta ishlaydi

HALOL TA’LIM platformasi O‘zbekiston yoshlar ittifoqi Qarshi davlat texnika universiteti boshlang‘ich tashkiloti tashabbusi bilan yaratilgan. Ma’lumotlar "Shaxsga doir ma’lumotlar to‘g‘risida"gi O‘zbekiston Respublikasi Qonuni talablariga muvofiq qayta ishlanadi.

## 2. Qanday ma’lumotlar yig‘iladi

| Ma’lumot | Maqsad |
|---|---|
| Ism, familiya, otasining ismi | Hisobni yuritish, sertifikat |
| Elektron pochta, telefon | Kirish, tasdiqlash, parolni tiklash |
| Fakultet, yo‘nalish, kurs, guruh, ta’lim shakli | So‘rovnoma auditoriyasi, umumlashtirilgan statistika |
| Murojaat matni va dalillar | Murojaatni ko‘rib chiqish |
| So‘rovnoma javoblari | Umumlashtirilgan natijalar (profilga bog‘lanmaydi) |
| Viktorina natijalari | Ball, badge va sertifikat |

Platforma pasport ma’lumotlari, JSHSHIR yoki biometrik ma’lumotlarni **so‘ramaydi**.

## 3. Kim nimani ko‘radi

| Rol | Ko‘radigan ma’lumot |
|---|---|
| Talaba | Faqat o‘z profili, murojaatlari va natijalari |
| Tekshiruvchi | Faqat o‘ziga biriktirilgan murojaat mazmuni, murojaatchi shaxsisiz |
| Universitet administratori | Murojaatlar mazmuni, murojaatchi shaxsisiz; umumlashtirilgan hisobotlar |
| Maxfiylik bo‘yicha mas’ul | "Maxfiy" rejimdagi murojaatchi shaxsini faqat yozma asos bilan; har bir ko‘rish qayd etiladi |
| Yoshlar ittifoqi koordinatori | So‘rovnomalar, yangiliklar va umumlashtirilgan statistika; murojaatchilar shaxsini ko‘rmaydi |

"Shaxsi ko‘rsatilmagan" rejimdagi murojaatlarda murojaatchi bilan bog‘lanish maxfiy kalitga asoslangan himoyalangan identifikator orqali saqlanadi va platforma orqali hech kimga ochilmaydi.

Ro‘yxatdan o‘tish majburiy bo‘lgani uchun platforma **mutlaq anonim emas**. Biz buni ochiq aytamiz va himoya choralarini yuqorida tavsiflaymiz.

## 4. Uchinchi tomonlar

Murojaatlar mazmuni reklama, tahlil (analytics) yoki tashqi sun’iy intellekt xizmatlariga yuborilmaydi. Platformada reklama trekerlari va sessiyani yozib oluvchi vositalar ishlatilmaydi.

## 5. Saqlash muddati

- Yakunlangan murojaatlar va dalillar: yakunlangan kundan boshlab platforma sozlamalarida belgilangan muddat (standart holatda 3 yil), keyin avtomatik o‘chiriladi.
- Profil: hisob o‘chirilguncha.
- O‘qilgan bildirishnomalar: 1 yil.
- Audit jurnali: xavfsizlik va hisobdorlik uchun saqlanadi.

## 6. Sizning huquqlaringiz

Siz shaxsiy kabinetdagi "Maxfiylik sozlamalari" bo‘limida ma’lumotlaringizni yuklab olishingiz, profilingizni tahrirlashingiz va hisobingizni o‘chirishingiz mumkin. Hisob o‘chirilganda murojaatlaringiz siz bilan bog‘lanmagan holda qoladi.
$md$),

('foydalanish-shartlari', 'Foydalanish shartlari', $md$
> **Loyiha.** Universitetning vakolatli mas’ullari tomonidan tasdiqlanishi kerak.

## 1. Platformaning maqsadi

Platforma akademik halollikni qo‘llab-quvvatlash, ko‘chirmachilikning oldini olish, talabalar fikrini o‘rganish va murojaatlarni maxfiy tarzda ko‘rib chiqish uchun mo‘ljallangan.

## 2. Foydalanuvchi majburiyatlari

- Ro‘yxatdan o‘tishda to‘g‘ri ma’lumot kiritish.
- Hisob ma’lumotlarini boshqalarga bermaslik.
- Faqat haqiqatga asoslangan murojaat yuborish va bevosita kuzatgan holatni taxmin yoki eshitilgan ma’lumotdan ajratib ko‘rsatish.
- Faqat qonuniy ravishda o‘zida mavjud bo‘lgan dalillarni yuklash.
- Boshqa shaxslarning keraksiz shaxsiy ma’lumotlarini dalillardan olib tashlash.

## 3. Taqiqlanadi

- Ataylab yolg‘on murojaat yuborish yoki kimnidir tuhmat qilish.
- Platformadan pullik akademik xizmatlarni reklama qilish uchun foydalanish.
- Tizim xavfsizligini buzishga urinish.

## 4. Murojaat ayblov emas

Murojaatning kelib tushishi hech kimning aybdor ekanligini anglatmaydi. Har bir murojaat dalillar asosida, tegishli shaxsga tushuntirish berish imkoniyati yaratilgan holda va universitetning tasdiqlangan ichki tartiblariga muvofiq ko‘rib chiqiladi. Platforma avtomatik ravishda jazo yoki aybdorlik darajasini belgilamaydi.

## 5. Mukofotlar

Badge va sertifikatlar faqat ta’limiy faollik uchun beriladi. Murojaat yuborganlik yoki boshqalar haqida xabar berganlik uchun mukofot berilmaydi.
$md$),

('murojaatlarni-korib-chiqish', 'Murojaatlarni ko‘rib chiqish tartibi', $md$
> **Loyiha.** Universitetning tasdiqlangan ichki tartiblari bilan muvofiqlashtirilishi kerak.

## Bosqichlar

1. **Qabul qilindi** — murojaat ro‘yxatga olinadi va noyob raqam beriladi.
2. **Dastlabki o‘rganish** — murojaat platforma vakolatiga kirishi va ma’lumot yetarliligi tekshiriladi.
3. **Qo‘shimcha ma’lumot talab etiladi** — kerak bo‘lsa, murojaatchiga platforma orqali savol yuboriladi.
4. **Tekshiruv jarayonida** — dalillar o‘rganiladi, tegishli shaxsga tushuntirish berish imkoniyati yaratiladi.
5. **Ko‘rib chiqildi** — tekshiruv yakunlanadi.
6. **Tasdiqlandi / Tasdiqlanmadi** — vakolatli shaxs qarorni rasmiylashtiradi.
7. **Yakunlandi** — ish yopiladi.

## Qaror qabul qilish shartlari

Qaror rasmiylashtirilishidan oldin tizim quyidagilarni majburiy qiladi:

- dalillar ko‘rib chiqilganini tasdiqlash;
- tegishli shaxsdan tushuntirish olingani yoki olinmagan sababini qayd etish;
- universitetning tegishli ichki tartibiga havola;
- qaror asoslarining yozma bayoni.

Har bir harakat audit jurnalida qayd etiladi.

## Xolislik

Murojaatni tekshiruvchi murojaatchi shaxsini ko‘rmaydi. Bir fakultetdan ko‘p murojaat kelishi o‘sha fakultetda qoidabuzarlik ko‘p ekanini anglatmaydi; hisobotlarda kelib tushgan va tasdiqlangan holatlar alohida ko‘rsatiladi.
$md$),

('shaxsiy-malumotlarni-himoya', 'Shaxsiy ma’lumotlarni himoya qilish', $md$
> **Loyiha.** Texnik choralar tavsifi. Universitet mas’ullari tomonidan tasdiqlanishi kerak.

## Texnik choralar

- **Ma’lumotlar bazasi darajasida kirish nazorati (RLS).** Har bir so‘rov foydalanuvchi roli va ruxsatlari bo‘yicha server tomonida tekshiriladi.
- **Murojaat va profilni ajratish.** Murojaatlar jadvalida foydalanuvchi identifikatori saqlanmaydi; bog‘lanish alohida, to‘liq yopiq jadvalda.
- **So‘rovnoma javoblarini ajratish.** Kim qatnashgani va qanday javob bergani alohida, bir-biriga bog‘lanmagan holda saqlanadi; vaqt belgisi kun aniqligigacha qisqartiriladi.
- **Kichik guruhlarni yashirish.** Natijalar belgilangan chegaradan (standart 5 kishi) kam bo‘lsa ko‘rsatilmaydi.
- **Maxfiy fayl ombori.** Dalillar ommaviy havolasiz saqlanadi; ruxsatli xodimga 60 soniyalik vaqtinchalik havola beriladi va har bir ko‘rish qayd etiladi.
- **Fayl tekshiruvi.** Fayl turi, hajmi va ichki imzosi tekshiriladi; rasmlardagi metama’lumotlarni (EXIF) yuklashdan oldin olib tashlash tavsiya qilinadi.
- **Xodimlar uchun ikki bosqichli autentifikatsiya.**
- **Audit jurnali.** Shaxsiy ma’lumotlarni ko‘rish, eksport qilish va o‘zgartirish qayd etiladi; jurnalni tahrirlab bo‘lmaydi.
- **Shifrlangan aloqa (HTTPS).**
$md$),

('qarorga-etiroz', 'Qarorga e’tiroz bildirish', $md$
> **Loyiha.** Universitetning ichki tartiblariga muvofiqlashtirilishi kerak.

Murojaat bo‘yicha qaror bilan rozi bo‘lmasangiz:

1. Shaxsiy kabinetda murojaat sahifasini oching.
2. "Xabar yozish" orqali e’tirozingizni asoslari bilan yozing.
3. Yangi dalil bo‘lsa, uni biriktiring.

E’tiroz universitetning tasdiqlangan tartibiga muvofiq qayta ko‘rib chiqiladi. Murojaatda ko‘rsatilgan shaxs ham qaror bo‘yicha universitetning belgilangan tartibida e’tiroz bildirish huquqiga ega.
$md$),

('murojaatchilarni-himoya', 'Murojaat qiluvchilarni himoya qilish', $md$
> **Loyiha.** Universitet mas’ullari tomonidan tasdiqlanishi kerak.

- Murojaatchi shaxsi tekshiruvchiga ko‘rsatilmaydi.
- "Maxfiy" rejimda shaxsni faqat maxfiylik bo‘yicha mas’ul yozma asos bilan ko‘rishi mumkin; har bir ko‘rish audit jurnalida qayd etiladi va murojaat sahifangizda ko‘rsatiladi.
- "Shaxsi ko‘rsatilmagan" rejimda shaxs platforma orqali hech kimga ochilmaydi.
- Elektron pochta va SMS xabarlarida murojaat mazmuni yoki boshqa shaxslarning ism-familiyasi yozilmaydi.
- Murojaat yuborgani uchun talabaga nisbatan har qanday bosim yoki ta’qib qat’iyan taqiqlanadi. Bunday holat yuz bersa, yangi murojaat yuboring.
$md$),

('boglanish', 'Bog‘lanish', $md$
Savollar va takliflar uchun O‘zbekiston yoshlar ittifoqi Qarshi davlat texnika universiteti boshlang‘ich tashkilotiga murojaat qiling.

Aloqa ma’lumotlari administrator tomonidan platforma sozlamalarida kiritiladi va quyida avtomatik ko‘rsatiladi.

> Akademik halollik buzilishi haqida xabar bermoqchi bo‘lsangiz, bu sahifa o‘rniga **maxfiy murojaat** shaklidan foydalaning — u yerda ma’lumotlaringiz himoyalangan.
$md$)
on conflict (slug) do nothing;

-- =====================================================================
-- Ko‘p beriladigan savollar (HALOL AI ham FAQ rejimida shulardan foydalanadi)
-- =====================================================================
insert into public.faqs (question, answer, category, keywords, sort_order)
select * from (values
  ('Murojaat yuborish uchun ro‘yxatdan o‘tish shartmi?',
   'Ha. Ro‘yxatdan o‘tish soxta murojaatlarning oldini oladi va murojaatingiz holatini kuzatish imkonini beradi. Shu sababli platforma mutlaq anonim emas, lekin murojaatchi shaxsi tekshiruvchilarga ko‘rsatilmaydi.',
   'complaints', array['royxat', 'ro‘yxat', 'anonim', 'murojaat', 'shart'], 1),
  ('"Maxfiy" va "Shaxsi ko‘rsatilmagan" rejimlarining farqi nima?',
   '"Maxfiy" rejimda shaxsingizni faqat maxfiylik bo‘yicha mas’ul yozma asos bilan ko‘rishi mumkin (masalan, sizni himoya qilish yoki qo‘shimcha aniqlik kiritish zarur bo‘lsa) va har bir ko‘rish qayd etiladi. "Shaxsi ko‘rsatilmagan" rejimda murojaat himoyalangan identifikator orqali bog‘lanadi va shaxsingiz platforma orqali hech kimga ochilmaydi.',
   'privacy', array['maxfiy', 'shaxsi', 'rejim', 'farq', 'kim ko‘radi'], 2),
  ('Murojaatimni kim ko‘radi?',
   'Murojaat mazmunini unga biriktirilgan tekshiruvchi va universitet administratori ko‘radi, lekin ular sizning ism-familiyangizni ko‘rmaydi. Yoshlar ittifoqi koordinatori faqat umumlashtirilgan statistikani ko‘radi.',
   'privacy', array['kim', 'ko‘radi', 'koradi', 'tekshiruvchi', 'administrator'], 3),
  ('Murojaat holatini qanday kuzataman?',
   'Shaxsiy kabinetdagi "Mening murojaatlarim" bo‘limida har bir murojaatning holati va tarixi ko‘rsatiladi. Holat o‘zgarganda bildirishnoma keladi. Murojaat raqami (masalan, HT-2026-A7K9X2) faqat tizimga kirgan holda ishlaydi.',
   'complaints', array['holat', 'kuzatish', 'raqam', 'status'], 4),
  ('Dalil biriktirish majburiymi?',
   'Yo‘q. Dalil ixtiyoriy. Agar biriktirsangiz, faqat qonuniy ravishda o‘zingizda mavjud bo‘lgan fayllarni yuklang va boshqa shaxslarning keraksiz shaxsiy ma’lumotlarini olib tashlang. JPG, PNG, WEBP, PDF, DOCX, MP4 va MP3 formatlari qabul qilinadi.',
   'complaints', array['dalil', 'fayl', 'rasm', 'yuklash'], 5),
  ('So‘rovnoma javoblarim kimga ko‘rinadi?',
   'Hech kimga shaxsan ko‘rinmaydi. Qatnashganingiz va javoblaringiz alohida, bir-biriga bog‘lanmagan holda saqlanadi. Natijalar faqat umumlashtirilgan shaklda va yetarli ishtirokchi bo‘lganda ko‘rsatiladi. Javoblar intizomiy tekshiruv uchun ishlatilmaydi.',
   'surveys', array['sorovnoma', 'so‘rovnoma', 'javob', 'kim', 'anonim'], 6),
  ('Bir so‘rovnomada necha marta ovoz bera olaman?',
   'Faqat bir marta. Natijalar ovoz berganingizdan keyin ko‘rinadi.',
   'surveys', array['ovoz', 'necha', 'marta'], 7),
  ('Murojaatim yolg‘on bo‘lib chiqsa nima bo‘ladi?',
   'Murojaatda bevosita kuzatganingizni taxmin yoki eshitgan ma’lumotdan ajratib ko‘rsatish imkoniyati bor. Halol niyatda yuborilgan, lekin tasdiqlanmagan murojaat qoidabuzarlik emas. Ataylab yolg‘on ma’lumot berish esa foydalanish shartlariga zid.',
   'complaints', array['yolg‘on', 'tasdiqlanmadi', 'xato'], 8),
  ('Hisobimni o‘chira olamanmi?',
   'Ha. "Maxfiylik sozlamalari" bo‘limida ma’lumotlaringizni yuklab olishingiz va hisobingizni o‘chirishingiz mumkin. Hisob o‘chirilganda murojaatlaringiz siz bilan bog‘lanmagan holda qoladi.',
   'account', array['hisob', 'o‘chirish', 'ochirish', 'delete'], 9),
  ('Parolimni unutdim. Nima qilaman?',
   'Kirish sahifasidagi "Parolni unutdim" havolasini bosing va elektron pochtangizni kiriting. Parolni tiklash havolasi pochtangizga yuboriladi.',
   'account', array['parol', 'unutdim', 'tiklash'], 10),
  ('Mustaqil ishni qanday to‘g‘ri tayyorlayman?',
   'Kutubxonadagi "Mustaqil ish qanday tayyorlanadi?" maqolasida topshiriqni tushunishdan himoyagacha bo‘lgan 7 bosqich bor. Asosiy maslahat: ishni muddatdan kamida bir hafta oldin boshlang va manbalarni darhol qayd qilib boring.',
   'general', array['mustaqil', 'ish', 'tayyorlash', 'referat'], 11),
  ('Manbani qanday ko‘rsataman?',
   'So‘zma-so‘z olingan matnni qo‘shtirnoqqa oling, matn ichida qisqa havola va ish oxirida to‘liq manba keltiring. Parafraz qilganda ham manba ko‘rsatiladi. Batafsil — kutubxonadagi "Iqtibos keltirish qoidalari" maqolasida.',
   'general', array['manba', 'iqtibos', 'havola', 'citation'], 12)
) as v(question, answer, category, keywords, sort_order)
where not exists (select 1 from public.faqs);
