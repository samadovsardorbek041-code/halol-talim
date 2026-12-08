-- =====================================================================
-- HALOL TA’LIM — 1-migratsiya: asosiy sxema (Netlify Database / PostgreSQL)
-- =====================================================================
-- Ma’lumotlar bazasiga faqat server (Netlify Functions) ulanadi. Brauzer bazaga
-- to‘g‘ridan-to‘g‘ri kira olmaydi: har bir so‘rov serverda ruxsat tekshiruvidan o‘tadi.
-- Joriy foydalanuvchi har bir tranzaksiya boshida server tomonidan o‘rnatiladi:
--   app.user_id  — foydalanuvchi ID (yoki bo‘sh)
--   app.aal      — 'aal1' (parol) yoki 'aal2' (parol + autentifikator kodi)
--   app.user_ref — HMAC(user_id) — "ismsiz" murojaatlar uchun himoyalangan identifikator

create schema if not exists auth;
create schema if not exists private;

-- ---------------------------------------------------------------------
-- Autentifikatsiya (o‘z tizimimiz)
-- ---------------------------------------------------------------------
create table auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text not null unique check (email = lower(email) and char_length(email) between 5 and 254),
  password_hash       text not null,
  raw_user_meta_data  jsonb not null default '{}'::jsonb,
  must_change_password boolean not null default false,
  last_sign_in_at     timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Sessiya tokeni brauzerda faqat httpOnly cookie’da; bazada uning SHA-256 xeshi saqlanadi
create table auth.sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  token_hash    text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  aal           text not null default 'aal1' check (aal in ('aal1', 'aal2')),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null
);
create index sessions_user_idx on auth.sessions(user_id);
create index sessions_expires_idx on auth.sessions(expires_at);

-- TOTP (Google Authenticator) — sir kalit AES-256-GCM bilan shifrlangan holda saqlanadi
create table auth.mfa_factors (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  secret_enc      text not null,
  friendly_name   text not null default 'Autentifikator',
  status          text not null default 'unverified' check (status in ('unverified', 'verified')),
  last_used_step  bigint,
  created_at      timestamptz not null default now()
);
create index mfa_factors_user_idx on auth.mfa_factors(user_id);
create unique index mfa_factors_one_verified on auth.mfa_factors(user_id) where status = 'verified';

-- Cheklov hodisalari (kirish urinishlari, ro‘yxatdan o‘tish, MFA kodlari).
-- E-pochta va IP faqat HMAC xesh ko‘rinishida saqlanadi.
create table auth.rate_events (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('login_email', 'login_ip', 'register_ip', 'mfa_user', 'reset_ip')),
  key_hash    text not null,
  success     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index rate_events_lookup_idx on auth.rate_events(kind, key_hash, created_at desc);

-- Administrator yaratadigan bir martalik parol tiklash havolalari
create table auth.password_reset_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by  uuid references auth.users(id) on delete set null,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- Joriy foydalanuvchi (server tranzaksiya ichida o‘rnatadi)
create or replace function auth.uid()
returns uuid language sql stable set search_path = '' as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create or replace function auth.jwt()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('aal', coalesce(nullif(current_setting('app.aal', true), ''), 'aal1'))
$$;

-- Kriptografik tasodifiy baytlar (gen_random_uuid kuchli tasodifiy manbadan foydalanadi;
-- UUID ning versiya/variant bitlari bo‘lgan 6- va 8-baytlar tashlab yuboriladi)
create or replace function private.random_bytes(_n int)
returns bytea language plpgsql volatile set search_path = '' as $$
declare
  out bytea := ''::bytea;
  u bytea;
begin
  while length(out) < _n loop
    u := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    out := out || substring(u from 1 for 6) || substring(u from 8 for 1) || substring(u from 10 for 7);
  end loop;
  return substring(out from 1 for _n);
end $$;

-- ---------------------------------------------------------------------
-- Universitet tuzilmasi
-- ---------------------------------------------------------------------
create table public.universities (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 200),
  short_name  text check (char_length(short_name) <= 30),
  logo_url    text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (name)
);

create table public.faculties (
  id             uuid primary key default gen_random_uuid(),
  university_id  uuid not null references public.universities(id) on delete restrict,
  name           text not null check (char_length(name) between 2 and 200),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (university_id, name)
);
create index faculties_university_idx on public.faculties(university_id);

create table public.directions (
  id              uuid primary key default gen_random_uuid(),
  faculty_id      uuid not null references public.faculties(id) on delete restrict,
  name            text not null check (char_length(name) between 2 and 200),
  direction_code  text check (direction_code ~ '^[0-9A-Za-z.\-]{2,20}$'),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (faculty_id, name)
);
create index directions_faculty_idx on public.directions(faculty_id);

-- Ta’lim shakllari administrator tomonidan boshqariladi
create table public.education_forms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 2 and 60),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.academic_groups (
  id                 uuid primary key default gen_random_uuid(),
  direction_id       uuid not null references public.directions(id) on delete restrict,
  group_name         text not null check (char_length(group_name) between 1 and 30),
  course             smallint not null check (course between 1 and 5),
  education_type_id  uuid references public.education_forms(id) on delete set null,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (direction_id, group_name)
);
create index academic_groups_direction_idx on public.academic_groups(direction_id, course);

-- ---------------------------------------------------------------------
-- Profillar (auth.users bilan 1:1)
-- ---------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key default gen_random_uuid(),
  auth_user_id       uuid not null unique references auth.users(id) on delete cascade,
  first_name         text not null check (char_length(first_name) between 1 and 60),
  last_name          text not null check (char_length(last_name) between 1 and 60),
  patronymic         text check (char_length(patronymic) <= 60),
  phone              text check (phone ~ '^\+998[0-9]{9}$'),
  email              text not null check (char_length(email) <= 254),
  university_id      uuid references public.universities(id) on delete set null,
  faculty_id         uuid references public.faculties(id) on delete set null,
  direction_id       uuid references public.directions(id) on delete set null,
  course             smallint check (course between 1 and 5),
  group_id           uuid references public.academic_groups(id) on delete set null,
  education_type_id  uuid references public.education_forms(id) on delete set null,
  account_status     text not null default 'active' check (account_status in ('active', 'suspended')),
  locale             text not null default 'uz' check (locale in ('uz', 'ru', 'en')),
  terms_accepted_at  timestamptz,
  is_demo            boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index profiles_faculty_idx on public.profiles(faculty_id);
create index profiles_group_idx on public.profiles(group_id);

-- ---------------------------------------------------------------------
-- Rollar va ruxsatlar (RBAC)
-- ---------------------------------------------------------------------
create table public.roles (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique check (name ~ '^[a-z_]{3,40}$'),
  description  text
);

create table public.permissions (
  id               uuid primary key default gen_random_uuid(),
  permission_name  text not null unique check (permission_name ~ '^[a-z_]+\.[a-z_]+$'),
  description      text
);

create table public.role_permissions (
  role_id        uuid not null references public.roles(id) on delete cascade,
  permission_id  uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table public.user_roles (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  role_id      uuid not null references public.roles(id) on delete cascade,
  assigned_by  uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (user_id, role_id)
);
create index user_roles_user_idx on public.user_roles(user_id);

-- ---------------------------------------------------------------------
-- Murojaatlar
-- ---------------------------------------------------------------------
create table public.complaint_categories (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[a-z_]{3,40}$'),
  title        text not null,
  description  text,
  icon         text not null default 'flag',
  sort_order   int not null default 0,
  is_active    boolean not null default true
);

-- Murojaat jadvalida foydalanuvchi identifikatori YO‘Q.
-- Murojaatchi bilan bog‘lanish faqat complaint_identity_links orqali.
create table public.complaints (
  id                       uuid primary key default gen_random_uuid(),
  tracking_code            text not null unique check (tracking_code ~ '^HT-[0-9]{4}-[A-Z0-9]{6}$'),
  category_id              uuid not null references public.complaint_categories(id) on delete restrict,
  faculty_id               uuid references public.faculties(id) on delete set null,
  direction_id             uuid references public.directions(id) on delete set null,
  subject                  text check (char_length(subject) <= 200),
  description              text not null check (char_length(description) between 30 and 5000),
  incident_date            date,
  incident_location        text check (char_length(incident_location) <= 300),
  occurrence               text not null default 'unknown' check (occurrence in ('once', 'repeated', 'unknown')),
  information_source_type  text not null check (information_source_type in ('witnessed', 'heard', 'assumption')),
  privacy_level            text not null check (privacy_level in ('confidential', 'unnamed')),
  status                   text not null default 'received' check (status in (
                              'received', 'preliminary_review', 'info_requested', 'under_investigation',
                              'reviewed', 'confirmed', 'not_confirmed', 'closed')),
  assigned_reviewer_id     uuid references auth.users(id) on delete set null,
  -- Yakuniy qaror (faqat tekshiruvdan so‘ng, qo‘lda rasmiylashtiriladi)
  decision                 text check (decision in ('confirmed', 'not_confirmed')),
  decision_summary         text check (char_length(decision_summary) <= 4000),
  decision_regulation_ref  text check (char_length(decision_regulation_ref) <= 500),
  evidence_reviewed        boolean not null default false,
  explanation_obtained     boolean,
  explanation_note         text check (char_length(explanation_note) <= 2000),
  decided_by               uuid references auth.users(id) on delete set null,
  is_demo                  boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  resolved_at              timestamptz,
  check (status not in ('confirmed', 'not_confirmed') or decision = status)
);
create index complaints_status_idx on public.complaints(status, created_at desc);
create index complaints_category_idx on public.complaints(category_id);
create index complaints_faculty_idx on public.complaints(faculty_id);
create index complaints_reviewer_idx on public.complaints(assigned_reviewer_id);
create index complaints_created_idx on public.complaints(created_at desc);

-- Murojaat ↔ foydalanuvchi bog‘lanishi. Qat’iy RLS: hech qanday to‘g‘ridan-to‘g‘ri kirish yo‘q.
--  * confidential: user_id saqlanadi; faqat Privacy Officer asoslantirilgan holda ko‘radi.
--  * unnamed:      user_id saqlanmaydi; o‘rniga HMAC(user_id, pepper) — himoyalangan identifikator.
create table public.complaint_identity_links (
  id             uuid primary key default gen_random_uuid(),
  complaint_id   uuid not null unique references public.complaints(id) on delete cascade,
  user_id        uuid references auth.users(id) on delete cascade,
  user_ref       text check (user_ref ~ '^[0-9a-f]{64}$'),
  privacy_level  text not null check (privacy_level in ('confidential', 'unnamed')),
  created_at     timestamptz not null default date_trunc('day', now()),
  check (
    (privacy_level = 'confidential' and user_id is not null and user_ref is null) or
    (privacy_level = 'unnamed' and user_id is null and user_ref is not null)
  )
);
create index complaint_identity_links_user_idx on public.complaint_identity_links(user_id);
create index complaint_identity_links_ref_idx on public.complaint_identity_links(user_ref);

create table public.complaint_attachments (
  id            uuid primary key default gen_random_uuid(),
  complaint_id  uuid not null references public.complaints(id) on delete cascade,
  storage_path  text not null unique,
  file_name     text not null check (char_length(file_name) <= 120),
  file_type     text not null check (file_type in (
                  'image/jpeg', 'image/png', 'image/webp', 'application/pdf',
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                  'video/mp4', 'audio/mpeg')),
  file_size     bigint not null check (file_size > 0 and file_size <= 52428800),
  scan_status   text not null default 'uploading' check (scan_status in ('uploading', 'pending', 'clean', 'rejected')),
  created_at    timestamptz not null default now()
);
create index complaint_attachments_complaint_idx on public.complaint_attachments(complaint_id);

create table public.complaint_status_history (
  id            uuid primary key default gen_random_uuid(),
  complaint_id  uuid not null references public.complaints(id) on delete cascade,
  old_status    text,
  new_status    text not null,
  changed_by    uuid references auth.users(id) on delete set null,
  comment       text check (char_length(comment) <= 2000),
  created_at    timestamptz not null default now()
);
create index complaint_status_history_complaint_idx on public.complaint_status_history(complaint_id, created_at);

-- Murojaatchi xabarlarida sender_id har doim NULL (shaxs oshkor bo‘lmasligi uchun)
create table public.complaint_messages (
  id            uuid primary key default gen_random_uuid(),
  complaint_id  uuid not null references public.complaints(id) on delete cascade,
  sender_id     uuid references auth.users(id) on delete set null,
  sender_type   text not null check (sender_type in ('reporter', 'staff')),
  message       text not null check (char_length(message) between 1 and 3000),
  created_at    timestamptz not null default now(),
  check (sender_type = 'staff' or sender_id is null)
);
create index complaint_messages_complaint_idx on public.complaint_messages(complaint_id, created_at);

-- Ichki izohlar (faqat xodimlar)
create table public.complaint_notes (
  id            uuid primary key default gen_random_uuid(),
  complaint_id  uuid not null references public.complaints(id) on delete cascade,
  author_id     uuid not null default auth.uid() references auth.users(id) on delete set null,
  note          text not null check (char_length(note) between 1 and 3000),
  created_at    timestamptz not null default now()
);
create index complaint_notes_complaint_idx on public.complaint_notes(complaint_id, created_at);

-- ---------------------------------------------------------------------
-- So‘rovnomalar
-- ---------------------------------------------------------------------
create table public.surveys (
  id                   uuid primary key default gen_random_uuid(),
  title                text not null check (char_length(title) between 3 and 200),
  description          text check (char_length(description) <= 2000),
  cover_image          text,
  start_date           timestamptz,
  end_date             timestamptz,
  status               text not null default 'draft' check (status in ('draft', 'active', 'paused', 'closed')),
  results_published    boolean not null default false,
  audience_faculty_id  uuid references public.faculties(id) on delete set null,
  audience_course      smallint check (audience_course between 1 and 5),
  created_by           uuid references auth.users(id) on delete set null,
  is_demo              boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date > start_date)
);
create index surveys_status_idx on public.surveys(status);

create table public.survey_questions (
  id             uuid primary key default gen_random_uuid(),
  survey_id      uuid not null references public.surveys(id) on delete cascade,
  question_text  text not null check (char_length(question_text) between 3 and 500),
  help_text      text check (char_length(help_text) <= 500),
  question_type  text not null check (question_type in ('single', 'multiple', 'yes_no', 'rating', 'slider', 'text', 'scenario')),
  display_order  int not null default 0,
  is_required    boolean not null default true,
  is_sensitive   boolean not null default false,
  analytics_key  text check (analytics_key ~ '^[a-z_]{3,40}$'),
  settings       jsonb not null default '{}'::jsonb
);
create index survey_questions_survey_idx on public.survey_questions(survey_id, display_order);

create table public.survey_options (
  id             uuid primary key default gen_random_uuid(),
  question_id    uuid not null references public.survey_questions(id) on delete cascade,
  option_text    text not null check (char_length(option_text) between 1 and 300),
  display_order  int not null default 0,
  is_decline     boolean not null default false
);
create index survey_options_question_idx on public.survey_options(question_id, display_order);

-- Kim qatnashgani (javoblarsiz). Sana kun aniqligigacha qisqartiriladi.
create table public.survey_participation (
  id            uuid primary key default gen_random_uuid(),
  survey_id     uuid not null references public.surveys(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  completed_at  timestamptz not null default date_trunc('day', now()),
  unique (survey_id, user_id)
);

-- Javoblar (foydalanuvchiga bog‘lanmagan)
create table public.survey_responses (
  id                uuid primary key default gen_random_uuid(),
  survey_id         uuid not null references public.surveys(id) on delete cascade,
  submission_token  text not null unique default encode(private.random_bytes(16), 'hex'),
  created_at        timestamptz not null default date_trunc('day', now())
);
create index survey_responses_survey_idx on public.survey_responses(survey_id);

create table public.survey_answers (
  id             uuid primary key default gen_random_uuid(),
  response_id    uuid not null references public.survey_responses(id) on delete cascade,
  question_id    uuid not null references public.survey_questions(id) on delete cascade,
  option_id      uuid references public.survey_options(id) on delete cascade,
  answer_text    text check (char_length(answer_text) <= 2000),
  numeric_value  numeric check (numeric_value between 0 and 100),
  declined       boolean not null default false
);
create index survey_answers_question_idx on public.survey_answers(question_id);
create index survey_answers_option_idx on public.survey_answers(option_id);

-- ---------------------------------------------------------------------
-- Viktorinalar
-- ---------------------------------------------------------------------
create table public.quizzes (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 3 and 200),
  description    text,
  passing_score  int not null default 70 check (passing_score between 0 and 100),
  badge_name     text not null default 'Akademik halollik bilimdoni',
  status         text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at     timestamptz not null default now()
);

create table public.quiz_questions (
  id              uuid primary key default gen_random_uuid(),
  quiz_id         uuid not null references public.quizzes(id) on delete cascade,
  question_text   text not null check (char_length(question_text) between 5 and 600),
  answer_options  jsonb not null check (jsonb_typeof(answer_options) = 'array' and jsonb_array_length(answer_options) between 2 and 6),
  correct_answer  smallint not null check (correct_answer >= 0),
  explanation     text not null,
  topic           text,
  display_order   int not null default 0,
  check (correct_answer < jsonb_array_length(answer_options))
);
create index quiz_questions_quiz_idx on public.quiz_questions(quiz_id, display_order);

create table public.quiz_results (
  id                uuid primary key default gen_random_uuid(),
  quiz_id           uuid not null references public.quizzes(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  score             int not null check (score between 0 and 100),
  correct_count     int not null,
  total_count       int not null,
  level             text not null check (level in ('beginner', 'basic', 'good', 'expert')),
  certificate_code  text unique check (certificate_code ~ '^HTC-[A-Z0-9]{10}$'),
  completed_at      timestamptz not null default now()
);
create index quiz_results_user_idx on public.quiz_results(user_id, completed_at desc);

-- ---------------------------------------------------------------------
-- Bildirishnomalar
-- ---------------------------------------------------------------------
create table public.notifications (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid references auth.users(id) on delete cascade,
  user_ref           text check (user_ref ~ '^[0-9a-f]{64}$'),
  title              text not null check (char_length(title) <= 200),
  message            text not null check (char_length(message) <= 1000),
  notification_type  text not null default 'system' check (notification_type in ('survey', 'complaint', 'material', 'news', 'system')),
  link               text check (link ~ '^/[A-Za-z0-9/_\-?=&.%]*$'),
  is_read            boolean not null default false,
  created_at         timestamptz not null default now(),
  check (user_id is not null or user_ref is not null)
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
create index notifications_ref_idx on public.notifications(user_ref, created_at desc);

-- ---------------------------------------------------------------------
-- Kontent: yangiliklar, kutubxona, sahifalar, FAQ
-- ---------------------------------------------------------------------
create table public.news (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 3 and 200),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  excerpt       text check (char_length(excerpt) <= 400),
  content       text not null,
  cover_image   text,
  category      text not null default 'initiative' check (category in (
                  'initiative', 'seminar', 'prevention', 'survey_results', 'platform', 'contest')),
  author_id     uuid references auth.users(id) on delete set null,
  author_name   text check (char_length(author_name) <= 120),
  status        text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at  timestamptz,
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index news_published_idx on public.news(status, published_at desc);

create table public.articles (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 3 and 200),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  summary       text check (char_length(summary) <= 500),
  content       text not null,
  category      text not null check (category in (
                  'integrity', 'cheating', 'plagiarism_types', 'independent_work', 'sources',
                  'citation', 'ai', 'critical_thinking', 'time_management', 'free_help')),
  content_type  text not null default 'article' check (content_type in ('article', 'video', 'infographic', 'pdf', 'interactive')),
  media_url     text,
  cover_image   text,
  reading_minutes int check (reading_minutes between 1 and 120),
  sort_order    int not null default 0,
  status        text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index articles_category_idx on public.articles(category, sort_order);

-- Huquqiy sahifalar: universitet mas’ullari tasdiqlashi uchun tahrirlanadigan shaklda
create table public.static_pages (
  slug             text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title            text not null,
  content          text not null,
  approval_status  text not null default 'draft' check (approval_status in ('draft', 'approved')),
  approved_by      text,
  approved_at      timestamptz,
  updated_by       uuid references auth.users(id) on delete set null,
  updated_at       timestamptz not null default now()
);

create table public.faqs (
  id          uuid primary key default gen_random_uuid(),
  question    text not null,
  answer      text not null,
  category    text not null default 'general' check (category in ('general', 'complaints', 'privacy', 'surveys', 'account')),
  keywords    text[] not null default '{}',
  sort_order  int not null default 0,
  is_active   boolean not null default true
);

-- ---------------------------------------------------------------------
-- Audit va sozlamalar
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid,  -- FK ataylab yo‘q: foydalanuvchi o‘chirilsa ham iz saqlanadi
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  reason       text,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_entity_idx on public.audit_logs(entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs(actor_id);

create table public.platform_settings (
  id             uuid primary key default gen_random_uuid(),
  setting_key    text not null unique check (setting_key ~ '^[a-z_]{3,60}$'),
  setting_value  jsonb not null,
  is_public      boolean not null default false,
  description    text,
  updated_by     uuid references auth.users(id) on delete set null,
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- updated_at triggerlari
-- ---------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger complaints_touch before update on public.complaints for each row execute function private.touch_updated_at();
create trigger surveys_touch before update on public.surveys for each row execute function private.touch_updated_at();
create trigger news_touch before update on public.news for each row execute function private.touch_updated_at();
create trigger articles_touch before update on public.articles for each row execute function private.touch_updated_at();
create trigger static_pages_touch before update on public.static_pages for each row execute function private.touch_updated_at();
create trigger platform_settings_touch before update on public.platform_settings for each row execute function private.touch_updated_at();

-- Audit jurnali faqat qo‘shiladi: o‘zgartirish va o‘chirish taqiqlangan
create or replace function private.audit_logs_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_logs jadvali faqat yozish uchun (append-only)';
end $$;
create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function private.audit_logs_immutable();

create trigger auth_users_touch before update on auth.users for each row execute function private.touch_updated_at();
