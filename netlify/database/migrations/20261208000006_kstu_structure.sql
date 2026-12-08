-- =====================================================================
-- Qarshi davlat texnika universiteti tuzilmasi: fakultetlar va bakalavriat ta’lim yo‘nalishlari.
-- Manba: universitetning rasmiy sayti kstu.uz (fakultet sahifalari, 2026-yil dekabr holati).
-- Nomlar va kodlar saytdagidek olindi (apostroflar o‘zbek yozuviga moslashtirildi).
-- Saytda bir xil kod turli nomlar bilan berilgan holatlar ham shundayligicha qoldirildi —
-- admin panel → "Fakultetlar" va "Ta’lim yo‘nalishlari" bo‘limlarida tekshirib, tahrirlang.
-- Guruhlar admin panelda ("Guruhlar") kiritiladi.
-- =====================================================================

update public.universities
set short_name = 'QarDTU'
where name = 'Qarshi davlat texnika universiteti';

insert into public.faculties (university_id, name)
select u.id, f.name
from public.universities u
cross join (values
  ('Energetika muhandisligi fakulteti', 1),
  ('Transport va qurilish muhandisligi fakulteti', 2),
  ('Neft-gaz va geologiya fakulteti', 3),
  ('Irrigatsiya muhandisligi fakulteti', 4),
  ('Iqtisodiyot va boshqaruv fakulteti', 5),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 6),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 7)
) as f(name, ord)
where u.name = 'Qarshi davlat texnika universiteti'
on conflict (university_id, name) do nothing;

insert into public.directions (faculty_id, name, direction_code)
select f.id, d.name, d.code
from (values
  ('Energetika muhandisligi fakulteti', 'Energetika muhandisligi', '60710400'),
  ('Energetika muhandisligi fakulteti', 'Elektr muhandisligi', '60710500'),
  ('Energetika muhandisligi fakulteti', 'Texnologik jarayonlar va ishlab chiqarishni avtomatlashtirish va boshqarish', '60710900'),
  ('Energetika muhandisligi fakulteti', 'Mehnat muhofazasi va texnika xavfsizligi (Sanoatda)', '61020200'),
  ('Transport va qurilish muhandisligi fakulteti', 'Suv ta’minoti va kanalizatsiya tizimlarini loyihalashtirish va ekspluatatsiyasi', '60730500'),
  ('Transport va qurilish muhandisligi fakulteti', 'Gidrologiya (tarmoqlar bo‘yicha)', '60530300'),
  ('Transport va qurilish muhandisligi fakulteti', 'Qurilish muhandisligi', '60730300'),
  ('Transport va qurilish muhandisligi fakulteti', 'Materialshunoslik va yangi materiallar texnologiyasi', '60720600'),
  ('Transport va qurilish muhandisligi fakulteti', 'Yo‘l harakatini tashkil etish', '61040200'),
  ('Transport va qurilish muhandisligi fakulteti', 'Transport vositalari muhandisligi (turlar bo‘yicha)', '60712500'),
  ('Transport va qurilish muhandisligi fakulteti', 'Biotexnologiya', '60710200'),
  ('Transport va qurilish muhandisligi fakulteti', 'Kimyoviy texnologiyalar (yuqori malekulali birikmalar)', '60710100'),
  ('Transport va qurilish muhandisligi fakulteti', 'Kimyoviy texnologiyalar', '60710100'),
  ('Transport va qurilish muhandisligi fakulteti', 'Materialshunoslik', '60720300'),
  ('Transport va qurilish muhandisligi fakulteti', 'Muhandislik komunikatsiyalari va qurilish ekspluatatsiyasi', '60730400'),
  ('Transport va qurilish muhandisligi fakulteti', 'Metrologiya va standartlashtirish', '60710800'),
  ('Transport va qurilish muhandisligi fakulteti', 'Mexanika muhandisligi', '60712300'),
  ('Transport va qurilish muhandisligi fakulteti', 'Yengil sanoat muhandisligi', '60720700'),
  ('Transport va qurilish muhandisligi fakulteti', 'Kimyo muhandisligi', '60710100'),
  ('Transport va qurilish muhandisligi fakulteti', 'Arxitektura', '60730100'),
  ('Transport va qurilish muhandisligi fakulteti', 'Gidrotexnika va geotexnika muhandisligi', '60730600'),
  ('Transport va qurilish muhandisligi fakulteti', 'Yo‘l muhandisligi', '60730500'),
  ('Neft-gaz va geologiya fakulteti', 'Neft va gaz ishi (Neft va gaz konlarini ishga tushirish va ulardan foydalanish)', '60721800'),
  ('Neft-gaz va geologiya fakulteti', 'Texnologik mashinalar va jihozlar (faoliyat turlari bo‘yicha)', '60720700'),
  ('Neft-gaz va geologiya fakulteti', 'Qurilish muhandisligi: neft-gazni qayta ishlash sanoati obyektlari qurilishi', '60730300'),
  ('Neft-gaz va geologiya fakulteti', 'Neft va neft-gazni qayta ishlash texnologiyasi', '60721100'),
  ('Neft-gaz va geologiya fakulteti', 'Neft-gaz kimyo sanoati texnologiyasi', '60720900'),
  ('Neft-gaz va geologiya fakulteti', 'Foydali qazilma konlari geologiyasi, qidiruv va razvetkasi (faoliyat turlari bo‘yicha)', '60721600'),
  ('Neft-gaz va geologiya fakulteti', 'Konchilik ishi (faoliyat turlari bo‘yicha)', '60721500'),
  ('Neft-gaz va geologiya fakulteti', 'Marksheyderlik ishi', '60722000'),
  ('Neft-gaz va geologiya fakulteti', 'Metallurgiya muhandisligi', '60711200'),
  ('Irrigatsiya muhandisligi fakulteti', 'Suv xo‘jaligi va melioratsiya', '60812300'),
  ('Irrigatsiya muhandisligi fakulteti', 'Professional ta’lim (Suv xo‘jaligi va melioratsiya)', '60112400'),
  ('Irrigatsiya muhandisligi fakulteti', 'Gidrotexnika inshootlari va nasos stansiyalaridan foydalanish', '60812500'),
  ('Irrigatsiya muhandisligi fakulteti', 'Gidrotexnika qurilishi', '60812500'),
  ('Irrigatsiya muhandisligi fakulteti', 'Professional ta’lim (Gidrotexnika inshootlari va nasos stansiyalaridan foydalanish)', '60112400'),
  ('Irrigatsiya muhandisligi fakulteti', 'Ekologiya va atrof muhit muhofazasi', '60710400'),
  ('Irrigatsiya muhandisligi fakulteti', 'O‘simlikshunoslik (Ekin guruhlari bo‘yicha)', '60812200'),
  ('Irrigatsiya muhandisligi fakulteti', 'Iqtisodiyot', '60310100'),
  ('Irrigatsiya muhandisligi fakulteti', 'Suv xo‘jaligini tashkil etish va boshqarish', '60412300'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Iqtisodiyot', '60410100'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Logistika', '61010400'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Menejment', '60410800'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Statistika', '60410700'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Buxgalteriya hisobi', '60410200'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Bank ishi', '60410600'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Moliya va moliyaviy texnologiyalar', '60410500'),
  ('Iqtisodiyot va boshqaruv fakulteti', 'Sug‘urta ishi', null),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 'Kompyuter injiniringi', '60610500'),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 'Telekommunikatsiya texnologiyalari', '60611000'),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 'Axborot tizimlari va texnologiyalari', '60610100'),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 'Axborot xavfsizligi', '60610300'),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 'Dasturiy injiniring', '60610400'),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 'Pochta aloqasi', '60610800'),
  ('Raqamli texnologiyalar va sun’iy intellekt fakulteti', 'Axborot komunikatsiya texnologiyalari sohasida kasb ta’limi', '60611300'),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 'Oziq-ovqat texnologiyasi', null),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 'Oziq-ovqat xavfsizligi', null),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 'Texnologik jarayonlar va ishlab chiqarishni avtomatlashtirish va boshqarish', null),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 'Texnologik mashina va jihozlar', null),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 'Kimyo muhandisligi', null),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 'Metrologiya, standartlashtirish va mahsulot sifatini boshqarish', null),
  ('Shahrisabz oziq-ovqat muhandisligi fakulteti', 'Iqtisodiyot', null)
) as d(faculty, name, code)
join public.faculties f on f.name = d.faculty
join public.universities u on u.id = f.university_id and u.name = 'Qarshi davlat texnika universiteti'
on conflict (faculty_id, name) do nothing;

-- Universitetning rasmiy bog‘lanish ma’lumotlari (kstu.uz/uz/contact). Admin panel → Sozlamalarda o‘zgartirish mumkin.
update public.platform_settings set setting_value = '"+998 75 220-09-24"'::jsonb where setting_key = 'contact_phone' and setting_value = 'null'::jsonb;
update public.platform_settings set setting_value = '"kstu@kstu.uz"'::jsonb where setting_key = 'contact_email' and setting_value = 'null'::jsonb;
