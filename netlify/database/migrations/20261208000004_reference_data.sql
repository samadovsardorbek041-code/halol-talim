-- =====================================================================
-- HALOL TA’LIM — 5-migratsiya: tizim ishlashi uchun zarur ma’lumotnomalar
-- (rollar, ruxsatlar, sozlamalar, murojaat toifalari, ta’lim shakllari)
-- Bu demo ma’lumot emas — production bazasi uchun ham kerak.
-- =====================================================================

insert into public.roles (name, description) values
  ('student', 'Talaba: shaxsiy profil, murojaat yuborish va kuzatish, so‘rovnomalar, ta’limiy materiallar'),
  ('youth_coordinator', 'Yoshlar ittifoqi koordinatori: so‘rovnomalar, yangiliklar, ta’limiy loyihalar, umumlashtirilgan statistika'),
  ('case_reviewer', 'Tekshiruvchi: o‘ziga biriktirilgan murojaatlarni o‘rganish va statusini boshqarish'),
  ('privacy_officer', 'Maxfiylik bo‘yicha mas’ul: asoslantirilgan holatlarda himoyalangan identifikatsiya ma’lumotlarini ko‘rish'),
  ('university_admin', 'Universitet administratori: umumiy boshqaruv, tekshiruv jarayoni va hisobotlar'),
  ('super_admin', 'Super admin: texnik sozlamalar, rollar va ruxsatlar')
on conflict (name) do nothing;

insert into public.permissions (permission_name, description) values
  ('complaints.view_assigned', 'O‘ziga biriktirilgan murojaatlarni ko‘rish'),
  ('complaints.view_all', 'Barcha murojaatlarni ko‘rish (shaxs ma’lumotlarisiz)'),
  ('complaints.assign', 'Murojaatni tekshiruvchiga biriktirish'),
  ('complaints.update_status', 'Murojaat statusini o‘zgartirish va murojaatchiga xabar yozish'),
  ('complaints.decide', 'Yakuniy qarorni rasmiylashtirish'),
  ('complaints.notes', 'Ichki izohlar yozish va o‘qish'),
  ('evidence.view', 'Dalillarni xavfsiz ko‘rish'),
  ('identity.reveal', 'Maxfiy murojaatchining shaxsini asos bilan ko‘rish'),
  ('surveys.manage', 'So‘rovnomalarni boshqarish'),
  ('surveys.export', 'So‘rovnoma natijalarini eksport qilish'),
  ('quizzes.manage', 'Viktorinalarni boshqarish'),
  ('news.manage', 'Yangiliklarni boshqarish'),
  ('articles.manage', 'Kutubxona materiallarini boshqarish'),
  ('pages.manage', 'Huquqiy sahifalar va FAQni tahrirlash'),
  ('reference.manage', 'Fakultet, yo‘nalish, guruh, ta’lim shakli va toifalarni boshqarish'),
  ('users.view', 'Foydalanuvchilar ro‘yxatini ko‘rish (audit qilinadi)'),
  ('users.manage', 'Hisobni faollashtirish yoki to‘xtatish'),
  ('analytics.view', 'Tahliliy statistikani ko‘rish'),
  ('analytics.export', 'Hisobotlarni eksport qilish'),
  ('notifications.broadcast', 'Ommaviy bildirishnoma yuborish'),
  ('roles.manage', 'Rollar va ruxsatlarni boshqarish'),
  ('audit.view', 'Audit jurnalini ko‘rish'),
  ('settings.manage', 'Platforma sozlamalarini boshqarish')
on conflict (permission_name) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('youth_coordinator', array['surveys.manage', 'surveys.export', 'quizzes.manage', 'news.manage',
                              'articles.manage', 'analytics.view', 'notifications.broadcast']),
  ('case_reviewer',     array['complaints.view_assigned', 'complaints.update_status', 'complaints.notes', 'evidence.view']),
  ('privacy_officer',   array['complaints.view_all', 'identity.reveal', 'audit.view']),
  ('university_admin',  array['complaints.view_all', 'complaints.view_assigned', 'complaints.assign', 'complaints.update_status',
                              'complaints.decide', 'complaints.notes', 'evidence.view', 'analytics.view', 'analytics.export',
                              'users.view', 'users.manage', 'reference.manage', 'pages.manage', 'news.manage',
                              'notifications.broadcast', 'surveys.export']),
  ('super_admin',       array['roles.manage', 'settings.manage', 'audit.view', 'users.view', 'users.manage',
                              'reference.manage', 'pages.manage'])
) as m(role_name, perms)
join public.roles r on r.name = m.role_name
join public.permissions p on p.permission_name = any(m.perms)
on conflict do nothing;

insert into public.platform_settings (setting_key, setting_value, is_public, description) values
  ('min_group_size', '5', true, 'Kichik guruh chegarasi: bundan kam bo‘lsa natijalar yashiriladi'),
  ('complaint_daily_limit', '5', false, 'Bir foydalanuvchi 24 soatda yuborishi mumkin bo‘lgan murojaatlar soni'),
  ('complaint_retention_days', '1095', false, 'Yakunlangan murojaatlar saqlanadigan muddat (kun)'),
  ('max_attachments', '10', true, 'Bitta murojaatga biriktiriladigan fayllar soni'),
  ('require_admin_mfa', 'true', false, 'Xodimlar uchun ikki bosqichli autentifikatsiya majburiy'),
  ('ai_assistant_enabled', 'true', true, 'HALOL AI yordamchisi (API sozlanmagan bo‘lsa FAQ rejimi)'),
  ('logo_platform_url', 'null', true, 'HALOL TA’LIM logotipi (yuklangan asl fayl)'),
  ('logo_youth_union_url', 'null', true, 'O‘zbekiston yoshlar ittifoqi logotipi (yuklangan asl fayl)'),
  ('logo_university_url', 'null', true, 'Qarshi davlat texnika universiteti logotipi (yuklangan asl fayl)'),
  ('contact_email', 'null', true, 'Bog‘lanish uchun elektron pochta'),
  ('contact_phone', 'null', true, 'Bog‘lanish uchun telefon'),
  ('contact_address', '"Qashqadaryo viloyati, Qarshi shahri, Mustaqillik shoh ko‘chasi, 225-uy"', true, 'Manzil')
on conflict (setting_key) do nothing;

insert into public.universities (name, short_name) values
  ('Qarshi davlat texnika universiteti', 'QarDTU')
on conflict (name) do nothing;

insert into public.education_forms (name, sort_order) values
  ('Kunduzgi', 1), ('Sirtqi', 2), ('Kechki', 3), ('Masofaviy', 4)
on conflict (name) do nothing;

insert into public.complaint_categories (code, title, description, icon, sort_order) values
  ('paid_work_preparing', 'Mustaqil ishlarni pul evaziga tayyorlash',
   'Kimdir boshqa talabalar uchun mustaqil ishlarni haq evaziga yozib bermoqda.', 'banknote', 1),
  ('paid_work_ordering', 'Mustaqil ishlarni pul evaziga tayyorlatish',
   'Talaba o‘z mustaqil ishini pul to‘lab boshqa shaxsga yozdirmoqda.', 'hand-coins', 2),
  ('homework_selling', 'Uyga vazifalarni sotish',
   'Uyga vazifalar yoki ularning javoblari sotilmoqda.', 'notebook-pen', 3),
  ('report_selling', 'Referat va taqdimotlarni sotish',
   'Tayyor referat, taqdimot yoki slaydlar savdosi.', 'presentation', 4),
  ('coursework_outsourcing', 'Kurs ishlarini boshqa shaxslarga tayyorlatish',
   'Kurs ishi yoki loyiha uchinchi shaxsga bajartirilmoqda.', 'files', 5),
  ('internet_plagiarism', 'Internetdan ko‘chirmachilik qilish',
   'Internet manbalaridan manba ko‘rsatmasdan nusxa olish.', 'copy', 6),
  ('paid_service_ads', 'Pullik akademik xizmatlar reklamasi',
   'Talabalar guruhlari yoki kanallarida tayyor ish xizmatlari reklama qilinmoqda.', 'megaphone', 7),
  ('forced_purchase', 'Tayyor ish sotib olishga majburlash',
   'Talabani tayyor ish sotib olishga majburlash yoki bosim o‘tkazish.', 'shield-alert', 8),
  ('unfair_assessment', 'Akademik baholashdagi adolatsizlik',
   'Baholashda xolislik buzilishi bilan bog‘liq holatlar.', 'scale', 9),
  ('other', 'Boshqa holatlar',
   'Akademik halollik tamoyillariga zid boshqa holat.', 'circle-help', 10)
on conflict (code) do nothing;
