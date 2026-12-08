-- =====================================================================
-- HALOL TA’LIM — 3-migratsiya: server funksiyalari (RPC) va triggerlar
-- =====================================================================
-- Barcha funksiyalar SECURITY DEFINER va bo‘sh search_path bilan yozilgan.
-- Xatoliklar mashina o‘qiy oladigan kodlar bilan qaytariladi (frontend tarjima qiladi).

-- ---------------------------------------------------------------------
-- Yangi foydalanuvchi: profil + "student" roli
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m      jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_uni  uuid  := private.try_uuid(m ->> 'university_id');
  v_fac  uuid  := private.try_uuid(m ->> 'faculty_id');
  v_dir  uuid  := private.try_uuid(m ->> 'direction_id');
  v_grp  uuid  := private.try_uuid(m ->> 'group_id');
  v_edu  uuid  := private.try_uuid(m ->> 'education_type_id');
  v_course smallint := case when (m ->> 'course') ~ '^[1-5]$' then (m ->> 'course')::smallint end;
begin
  if v_uni is null or not exists (select 1 from public.universities where id = v_uni) then
    select id into v_uni from public.universities where is_active order by created_at limit 1;
  end if;
  if v_fac is not null and not exists (select 1 from public.faculties where id = v_fac) then v_fac := null; end if;
  if v_dir is not null and not exists (select 1 from public.directions where id = v_dir and faculty_id = v_fac) then v_dir := null; end if;
  if v_grp is not null and not exists (select 1 from public.academic_groups where id = v_grp and direction_id = v_dir) then v_grp := null; end if;
  if v_edu is not null and not exists (select 1 from public.education_forms where id = v_edu) then v_edu := null; end if;

  insert into public.profiles (auth_user_id, first_name, last_name, patronymic, phone, email,
    university_id, faculty_id, direction_id, course, group_id, education_type_id, locale, terms_accepted_at)
  values (
    new.id,
    coalesce(left(nullif(btrim(m ->> 'first_name'), ''), 60), '—'),
    coalesce(left(nullif(btrim(m ->> 'last_name'), ''), 60), '—'),
    left(nullif(btrim(m ->> 'patronymic'), ''), 60),
    case when (m ->> 'phone') ~ '^\+998[0-9]{9}$' then m ->> 'phone' end,
    coalesce(new.email, ''),
    v_uni, v_fac, v_dir, v_course, v_grp, v_edu,
    case when (m ->> 'locale') in ('uz', 'ru', 'en') then m ->> 'locale' else 'uz' end,
    case when (m ->> 'terms_accepted') = 'true' then now() end
  );

  insert into public.user_roles (user_id, role_id)
  select new.id, r.id from public.roles r where r.name = 'student'
  on conflict do nothing;

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.sync_user_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where auth_user_id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.sync_user_email();

-- Profil ma’lumotlarining izchilligi: yo‘nalish fakultetga, guruh yo‘nalishga tegishli bo‘lishi shart
create or replace function private.validate_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.direction_id is not null and not exists (
      select 1 from public.directions d where d.id = new.direction_id and d.faculty_id = new.faculty_id) then
    raise exception 'DIRECTION_FACULTY_MISMATCH';
  end if;
  if new.group_id is not null and not exists (
      select 1 from public.academic_groups g where g.id = new.group_id and g.direction_id = new.direction_id) then
    raise exception 'GROUP_DIRECTION_MISMATCH';
  end if;
  return new;
end $$;

create trigger profiles_validate before insert or update on public.profiles
  for each row execute function private.validate_profile();

-- ---------------------------------------------------------------------
-- Joriy foydalanuvchi huquqlari (frontend navigatsiyasi uchun; xavfsizlik serverda)
-- ---------------------------------------------------------------------
create or replace function public.my_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'roles', coalesce((select jsonb_agg(r.name order by r.name)
                       from public.user_roles ur join public.roles r on r.id = ur.role_id
                       where ur.user_id = auth.uid()), '[]'::jsonb),
    'permissions', coalesce((select jsonb_agg(distinct p.permission_name)
                       from public.user_roles ur
                       join public.role_permissions rp on rp.role_id = ur.role_id
                       join public.permissions p on p.id = rp.permission_id
                       where ur.user_id = auth.uid()), '[]'::jsonb),
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa_required', coalesce((select (setting_value #>> '{}')::boolean from public.platform_settings
                              where setting_key = 'require_admin_mfa'), true),
    'account_status', (select account_status from public.profiles where auth_user_id = auth.uid()),
    'user_ref', private.my_user_ref()
  )
$$;

-- ---------------------------------------------------------------------
-- Ommaviy statistika (shaxsiy ma’lumotlarsiz, kichik guruhlar yashiriladi)
-- ---------------------------------------------------------------------
create or replace function public.get_public_stats()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'students', (select count(*) from public.profiles p
                 where not p.is_demo and exists (
                   select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                   where ur.user_id = p.auth_user_id and r.name = 'student')),
    'complaints_total', (select count(*) from public.complaints where not is_demo),
    'complaints_reviewed', (select count(*) from public.complaints
                            where not is_demo and status in ('reviewed', 'confirmed', 'not_confirmed', 'closed')),
    'survey_participants', (select count(distinct sp.user_id) from public.survey_participation sp
                            join public.surveys s on s.id = sp.survey_id where not s.is_demo)
  )
$$;

create or replace function public.get_public_statistics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  k int := private.setting_int('min_group_size', 5);
begin
  return jsonb_build_object(
    'min_group_size', k,
    'totals', jsonb_build_object(
      'received', (select count(*) from public.complaints where not is_demo),
      'reviewed', (select count(*) from public.complaints where not is_demo
                   and status in ('reviewed', 'confirmed', 'not_confirmed', 'closed')),
      'confirmed', (select count(*) from public.complaints where not is_demo and decision = 'confirmed'),
      'not_confirmed', (select count(*) from public.complaints where not is_demo and decision = 'not_confirmed'),
      'avg_review_days', (select round(avg(extract(epoch from (resolved_at - created_at)) / 86400)::numeric, 1)
                          from public.complaints where not is_demo and resolved_at is not null),
      'quiz_completions', (select count(*) from public.quiz_results),
      'certificates', (select count(*) from public.quiz_results where certificate_code is not null),
      'survey_participants', (select count(*) from public.survey_participation)
    ),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'received', cnt, 'confirmed', conf) order by m)
      from (
        select gs as m,
               (select count(*) from public.complaints c where not c.is_demo
                  and c.created_at >= gs and c.created_at < gs + interval '1 month') as cnt,
               (select count(*) from public.complaints c where not c.is_demo and c.decision = 'confirmed'
                  and c.created_at >= gs and c.created_at < gs + interval '1 month') as conf
        from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') gs
      ) x), '[]'::jsonb),
    -- Toifalar kesimi: k dan kichik qiymatlar yashiriladi (null)
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('code', cc.code, 'title', cc.title,
               'received', case when x.cnt >= k then x.cnt end) order by cc.sort_order)
      from public.complaint_categories cc
      cross join lateral (select count(*) as cnt from public.complaints c
                          where c.category_id = cc.id and not c.is_demo) x
      where cc.is_active), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------
-- Murojaat yuborish
-- ---------------------------------------------------------------------
create or replace function private.generate_tracking_code()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 belgi, chalkash belgilar yo‘q
  b bytea; code text; i int;
begin
  loop
    b := private.random_bytes(6);
    code := 'HT-' || to_char(now(), 'YYYY') || '-';
    for i in 0..5 loop
      code := code || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.complaints where tracking_code = code);
  end loop;
  return code;
end $$;

create or replace function private.notify_complaint_owner(_cid uuid, _title text, _message text)
returns void language plpgsql security definer set search_path = '' as $$
declare l record;
begin
  select * into l from public.complaint_identity_links where complaint_id = _cid;
  if not found then return; end if;
  insert into public.notifications (user_id, user_ref, title, message, notification_type, link)
  values (l.user_id, l.user_ref, _title, _message, 'complaint', '/kabinet/murojaatlar/' || _cid::text);
end $$;

create or replace function private.status_label(_s text)
returns text language sql immutable set search_path = '' as $$
  select case _s
    when 'received' then 'Qabul qilindi'
    when 'preliminary_review' then 'Dastlabki o‘rganish'
    when 'info_requested' then 'Qo‘shimcha ma’lumot talab etiladi'
    when 'under_investigation' then 'Tekshiruv jarayonida'
    when 'reviewed' then 'Ko‘rib chiqildi'
    when 'confirmed' then 'Tasdiqlandi'
    when 'not_confirmed' then 'Tasdiqlanmadi'
    when 'closed' then 'Yakunlandi'
    else _s end
$$;

create or replace function public.submit_complaint(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_ref     text;
  v_limit   int  := private.setting_int('complaint_daily_limit', 5);
  v_recent  int;
  v_cat     uuid := private.try_uuid(p_payload ->> 'category_id');
  v_fac     uuid := private.try_uuid(p_payload ->> 'faculty_id');
  v_dir     uuid := private.try_uuid(p_payload ->> 'direction_id');
  v_desc    text := btrim(coalesce(p_payload ->> 'description', ''));
  v_subject text := nullif(btrim(coalesce(p_payload ->> 'subject', '')), '');
  v_loc     text := nullif(btrim(coalesce(p_payload ->> 'incident_location', '')), '');
  v_privacy text := p_payload ->> 'privacy_level';
  v_source  text := p_payload ->> 'information_source_type';
  v_occ     text := coalesce(nullif(p_payload ->> 'occurrence', ''), 'unknown');
  v_date    date;
  v_id      uuid;
  v_code    text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not private.is_active_user() then raise exception 'ACCOUNT_SUSPENDED'; end if;
  v_ref := private.my_user_ref();

  select count(*) into v_recent
  from public.complaint_identity_links l
  join public.complaints c on c.id = l.complaint_id
  where (l.user_id = v_uid or l.user_ref = v_ref) and c.created_at > now() - interval '24 hours';
  if v_recent >= v_limit then raise exception 'RATE_LIMITED'; end if;

  if v_cat is null or not exists (select 1 from public.complaint_categories where id = v_cat and is_active) then
    raise exception 'INVALID_CATEGORY';
  end if;
  if v_privacy not in ('confidential', 'unnamed') then raise exception 'INVALID_PRIVACY_LEVEL'; end if;
  if v_source not in ('witnessed', 'heard', 'assumption') then raise exception 'INVALID_SOURCE_TYPE'; end if;
  if v_occ not in ('once', 'repeated', 'unknown') then raise exception 'INVALID_OCCURRENCE'; end if;
  if char_length(v_desc) < 30 or char_length(v_desc) > 5000 then raise exception 'INVALID_DESCRIPTION'; end if;
  if v_subject is not null and char_length(v_subject) > 200 then raise exception 'INVALID_SUBJECT'; end if;
  if v_loc is not null and char_length(v_loc) > 300 then raise exception 'INVALID_LOCATION'; end if;
  if v_fac is not null and not exists (select 1 from public.faculties where id = v_fac) then raise exception 'INVALID_FACULTY'; end if;
  if v_dir is not null and not exists (select 1 from public.directions where id = v_dir and faculty_id = v_fac) then
    raise exception 'INVALID_DIRECTION';
  end if;
  if nullif(p_payload ->> 'incident_date', '') is not null then
    begin
      v_date := (p_payload ->> 'incident_date')::date;
    exception when others then raise exception 'INVALID_DATE';
    end;
    if v_date > current_date or v_date < date '2000-01-01' then raise exception 'INVALID_DATE'; end if;
  end if;

  v_code := private.generate_tracking_code();

  insert into public.complaints (tracking_code, category_id, faculty_id, direction_id, subject, description,
    incident_date, incident_location, occurrence, information_source_type, privacy_level)
  values (v_code, v_cat, v_fac, v_dir, v_subject, v_desc, v_date, v_loc, v_occ, v_source, v_privacy)
  returning id into v_id;

  if v_privacy = 'confidential' then
    insert into public.complaint_identity_links (complaint_id, user_id, privacy_level) values (v_id, v_uid, 'confidential');
  else
    insert into public.complaint_identity_links (complaint_id, user_ref, privacy_level) values (v_id, v_ref, 'unnamed');
  end if;

  insert into public.complaint_status_history (complaint_id, old_status, new_status, changed_by, comment)
  values (v_id, null, 'received', null, null);

  perform private.notify_complaint_owner(v_id, 'Murojaatingiz qabul qilindi',
    v_code || ' raqamli murojaatingiz qabul qilindi. Holatini shaxsiy kabinetda kuzatishingiz mumkin.');

  -- Yuborish audit qilinadi, lekin yuboruvchi identifikatori yozilmaydi
  perform private.log_audit('complaint.submitted', 'complaint', v_id::text, null,
    jsonb_build_object('privacy_level', v_privacy), true);

  return jsonb_build_object('id', v_id, 'tracking_code', v_code);
end $$;

-- ---------------------------------------------------------------------
-- Talaba: o‘z murojaatlari
-- ---------------------------------------------------------------------
create or replace function public.is_my_complaint(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.owns_complaint(p_id)
$$;

create or replace function public.get_my_complaints()
returns table (id uuid, tracking_code text, category_code text, category_title text, status text,
               privacy_level text, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.tracking_code, cc.code, cc.title, c.status, c.privacy_level, c.created_at, c.updated_at
  from public.complaints c
  join public.complaint_identity_links l on l.complaint_id = c.id
  join public.complaint_categories cc on cc.id = c.category_id
  where auth.uid() is not null
    and (l.user_id = auth.uid() or l.user_ref = private.my_user_ref())
  order by c.created_at desc
$$;

create or replace function public.find_my_complaint(p_code text)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.complaints c
  where c.tracking_code = upper(btrim(p_code)) and private.owns_complaint(c.id)
$$;

create or replace function public.get_my_complaint(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c record;
begin
  if not private.owns_complaint(p_id) then raise exception 'NOT_FOUND'; end if;
  select cm.*, cc.code as category_code, cc.title as category_title,
         f.name as faculty_name, d.name as direction_name
  into c
  from public.complaints cm
  join public.complaint_categories cc on cc.id = cm.category_id
  left join public.faculties f on f.id = cm.faculty_id
  left join public.directions d on d.id = cm.direction_id
  where cm.id = p_id;

  return jsonb_build_object(
    'id', c.id, 'tracking_code', c.tracking_code, 'status', c.status,
    'category_code', c.category_code, 'category_title', c.category_title,
    'faculty_name', c.faculty_name, 'direction_name', c.direction_name,
    'subject', c.subject, 'description', c.description, 'incident_date', c.incident_date,
    'incident_location', c.incident_location, 'occurrence', c.occurrence,
    'information_source_type', c.information_source_type, 'privacy_level', c.privacy_level,
    'decision', c.decision, 'decision_summary', c.decision_summary,
    'created_at', c.created_at, 'updated_at', c.updated_at, 'resolved_at', c.resolved_at,
    -- Tarixda kim o‘zgartirgani ko‘rsatilmaydi
    'history', coalesce((select jsonb_agg(jsonb_build_object('status', h.new_status, 'comment', h.comment,
                          'created_at', h.created_at) order by h.created_at)
                         from public.complaint_status_history h where h.complaint_id = p_id), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'sender_type', m.sender_type,
                          'message', m.message, 'created_at', m.created_at) order by m.created_at)
                         from public.complaint_messages m where m.complaint_id = p_id), '[]'::jsonb),
    'attachments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'file_name', a.file_name,
                          'file_type', a.file_type, 'file_size', a.file_size, 'scan_status', a.scan_status,
                          'created_at', a.created_at) order by a.created_at)
                         from public.complaint_attachments a where a.complaint_id = p_id and a.scan_status <> 'uploading'), '[]'::jsonb),
    -- Shaffoflik: shaxsingiz necha marta vakolatli mas’ul tomonidan ko‘rilgani
    'identity_access_count', (select count(*) from public.audit_logs al
                              where al.entity_type = 'complaint_identity' and al.entity_id = p_id::text
                                and al.action = 'identity.revealed')
  );
end $$;

create or replace function public.post_complaint_message(p_complaint_id uuid, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_msg text := btrim(coalesce(p_message, ''));
  v_reviewer uuid; v_code text;
begin
  if char_length(v_msg) < 1 or char_length(v_msg) > 3000 then raise exception 'INVALID_MESSAGE'; end if;
  select assigned_reviewer_id, tracking_code into v_reviewer, v_code from public.complaints where id = p_complaint_id;
  if not found then raise exception 'NOT_FOUND'; end if;

  if private.owns_complaint(p_complaint_id) then
    insert into public.complaint_messages (complaint_id, sender_id, sender_type, message)
    values (p_complaint_id, null, 'reporter', v_msg);
    if v_reviewer is not null then
      insert into public.notifications (user_id, title, message, notification_type, link)
      values (v_reviewer, 'Murojaatchidan yangi xabar', v_code || ' raqamli murojaat bo‘yicha yangi xabar keldi.',
              'complaint', '/admin/murojaatlar/' || p_complaint_id::text);
    end if;
  elsif private.staff_can_view_complaint(p_complaint_id) and private.has_permission('complaints.update_status') then
    insert into public.complaint_messages (complaint_id, sender_id, sender_type, message)
    values (p_complaint_id, auth.uid(), 'staff', v_msg);
    perform private.notify_complaint_owner(p_complaint_id, 'Murojaatingiz bo‘yicha yangi xabar',
      v_code || ' raqamli murojaatingiz bo‘yicha mas’ul xodimdan xabar keldi.');
    perform private.log_audit('complaint.message_sent', 'complaint', p_complaint_id::text);
  else
    raise exception 'NOT_FOUND';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Xodimlar: murojaatni boshqarish
-- ---------------------------------------------------------------------
create or replace function public.admin_change_status(p_id uuid, p_status text, p_comment text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c record;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  allowed jsonb := '{
    "received": ["preliminary_review", "info_requested", "closed"],
    "preliminary_review": ["info_requested", "under_investigation", "reviewed", "closed"],
    "info_requested": ["preliminary_review", "under_investigation", "closed"],
    "under_investigation": ["info_requested", "reviewed"],
    "reviewed": ["under_investigation"],
    "confirmed": ["closed"],
    "not_confirmed": ["closed"],
    "closed": []
  }'::jsonb;
begin
  if not (private.has_permission('complaints.update_status') and private.staff_can_view_complaint(p_id)) then
    raise exception 'FORBIDDEN';
  end if;
  select * into c from public.complaints where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_status in ('confirmed', 'not_confirmed') then raise exception 'USE_DECISION_FORM'; end if;
  if not (allowed -> c.status) ? p_status then raise exception 'INVALID_TRANSITION'; end if;
  if p_status = 'info_requested' and (v_comment is null or char_length(v_comment) < 10) then
    raise exception 'COMMENT_REQUIRED';
  end if;
  if p_status = 'closed' and c.decision is null and (v_comment is null or char_length(v_comment) < 10) then
    raise exception 'COMMENT_REQUIRED';
  end if;

  update public.complaints
     set status = p_status,
         resolved_at = case when p_status = 'closed' then coalesce(resolved_at, now()) else resolved_at end
   where id = p_id;

  insert into public.complaint_status_history (complaint_id, old_status, new_status, changed_by, comment)
  values (p_id, c.status, p_status, auth.uid(), v_comment);

  if p_status = 'info_requested' then
    insert into public.complaint_messages (complaint_id, sender_id, sender_type, message)
    values (p_id, auth.uid(), 'staff', v_comment);
    perform private.notify_complaint_owner(p_id, 'Qo‘shimcha ma’lumot talab etiladi',
      c.tracking_code || ' raqamli murojaatingiz bo‘yicha qo‘shimcha ma’lumot so‘raldi.');
  else
    perform private.notify_complaint_owner(p_id, 'Murojaatingiz holati yangilandi',
      c.tracking_code || ' raqamli murojaat holati: ' || private.status_label(p_status) || '.');
  end if;

  perform private.log_audit('complaint.status_changed', 'complaint', p_id::text, v_comment,
    jsonb_build_object('from', c.status, 'to', p_status));
end $$;

create or replace function public.admin_assign_reviewer(p_id uuid, p_reviewer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_code text; v_old uuid;
begin
  if not private.has_permission('complaints.assign') then raise exception 'FORBIDDEN'; end if;
  select tracking_code, assigned_reviewer_id into v_code, v_old from public.complaints where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_reviewer is not null and not exists (
      select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
      where ur.user_id = p_reviewer and r.name in ('case_reviewer', 'university_admin')) then
    raise exception 'INVALID_REVIEWER';
  end if;

  update public.complaints set assigned_reviewer_id = p_reviewer where id = p_id;

  if p_reviewer is not null then
    insert into public.notifications (user_id, title, message, notification_type, link)
    values (p_reviewer, 'Sizga murojaat biriktirildi', v_code || ' raqamli murojaat sizga ko‘rib chiqish uchun biriktirildi.',
            'complaint', '/admin/murojaatlar/' || p_id::text);
  end if;
  perform private.log_audit('complaint.assigned', 'complaint', p_id::text, null,
    jsonb_build_object('from', v_old, 'to', p_reviewer));
end $$;

-- Yakuniy qaror: avtomatik emas. Dalillar tekshirilgani, tushuntirish olingani va
-- universitet ichki tartibiga havola majburiy. Tizim jazo belgilamaydi.
create or replace function public.admin_decide(
  p_id uuid, p_decision text, p_summary text, p_regulation_ref text,
  p_evidence_reviewed boolean, p_explanation_obtained boolean, p_explanation_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if not (private.has_permission('complaints.decide') and private.staff_can_view_complaint(p_id)) then
    raise exception 'FORBIDDEN';
  end if;
  select * into c from public.complaints where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if c.status <> 'reviewed' then raise exception 'NOT_READY_FOR_DECISION'; end if;
  if p_decision not in ('confirmed', 'not_confirmed') then raise exception 'INVALID_DECISION'; end if;
  if coalesce(p_evidence_reviewed, false) is not true then raise exception 'EVIDENCE_REVIEW_REQUIRED'; end if;
  if p_explanation_obtained is null then raise exception 'EXPLANATION_STATUS_REQUIRED'; end if;
  if p_explanation_obtained = false and char_length(btrim(coalesce(p_explanation_note, ''))) < 10 then
    raise exception 'EXPLANATION_NOTE_REQUIRED';
  end if;
  if char_length(btrim(coalesce(p_summary, ''))) < 20 then raise exception 'SUMMARY_REQUIRED'; end if;
  if char_length(btrim(coalesce(p_regulation_ref, ''))) < 3 then raise exception 'REGULATION_REQUIRED'; end if;

  update public.complaints set
    status = p_decision, decision = p_decision, decision_summary = btrim(p_summary),
    decision_regulation_ref = btrim(p_regulation_ref), evidence_reviewed = true,
    explanation_obtained = p_explanation_obtained, explanation_note = nullif(btrim(coalesce(p_explanation_note, '')), ''),
    decided_by = auth.uid(), resolved_at = coalesce(resolved_at, now())
  where id = p_id;

  insert into public.complaint_status_history (complaint_id, old_status, new_status, changed_by, comment)
  values (p_id, c.status, p_decision, auth.uid(), btrim(p_summary));

  perform private.notify_complaint_owner(p_id, 'Murojaatingiz bo‘yicha qaror rasmiylashtirildi',
    c.tracking_code || ' raqamli murojaat holati: ' || private.status_label(p_decision) || '.');
  perform private.log_audit('complaint.decided', 'complaint', p_id::text, btrim(p_summary),
    jsonb_build_object('decision', p_decision, 'regulation', btrim(p_regulation_ref)));
end $$;

-- Privacy Officer: faqat maxfiy (confidential) rejimda, asos bilan, audit qilinadi
create or replace function public.admin_reveal_identity(p_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l record; p record; v_found boolean;
begin
  if not private.has_permission('identity.reveal') then raise exception 'FORBIDDEN'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 20 then raise exception 'REASON_REQUIRED'; end if;
  select * into l from public.complaint_identity_links where complaint_id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if l.privacy_level <> 'confidential' then raise exception 'IDENTITY_PROTECTED'; end if;

  select pr.first_name, pr.last_name, pr.patronymic, pr.phone, pr.email, pr.course,
         f.name as faculty, d.name as direction, g.group_name
  into p
  from public.profiles pr
  left join public.faculties f on f.id = pr.faculty_id
  left join public.directions d on d.id = pr.direction_id
  left join public.academic_groups g on g.id = pr.group_id
  where pr.auth_user_id = l.user_id;
  v_found := found;

  perform private.log_audit('identity.revealed', 'complaint_identity', p_id::text, btrim(p_reason));

  if not v_found then
    return jsonb_build_object('available', false);
  end if;
  return jsonb_build_object('available', true, 'first_name', p.first_name, 'last_name', p.last_name,
    'patronymic', p.patronymic, 'phone', p.phone, 'email', p.email, 'faculty', p.faculty,
    'direction', p.direction, 'group', p.group_name, 'course', p.course);
end $$;

create or replace function public.admin_get_complaint_audit(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.staff_can_view_complaint(p_id) then raise exception 'FORBIDDEN'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'action', a.action, 'reason', a.reason, 'metadata', a.metadata, 'created_at', a.created_at,
      'actor', case when a.actor_id is null then null
                    else (select pr.first_name || ' ' || pr.last_name from public.profiles pr where pr.auth_user_id = a.actor_id) end
    ) order by a.created_at)
    from public.audit_logs a
    where a.entity_id = p_id::text and a.entity_type in ('complaint', 'complaint_identity', 'complaint_evidence')
  ), '[]'::jsonb);
end $$;

create or replace function public.can_view_evidence(p_complaint_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_permission('evidence.view') and private.staff_can_view_complaint(p_complaint_id)
$$;

-- ---------------------------------------------------------------------
-- So‘rovnomalar
-- ---------------------------------------------------------------------
create or replace function public.submit_survey(p_survey_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s record; q record; a jsonb; pr record;
  v_uid uuid := auth.uid();
  v_response uuid;
  v_opts uuid[];
  v_value numeric;
  v_text text;
  v_max int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not private.is_active_user() then raise exception 'ACCOUNT_SUSPENDED'; end if;
  if jsonb_typeof(p_answers) <> 'array' then raise exception 'INVALID_ANSWERS'; end if;

  select * into s from public.surveys where id = p_survey_id;
  if not found or s.status <> 'active' then raise exception 'SURVEY_NOT_ACTIVE'; end if;
  if (s.start_date is not null and now() < s.start_date) or (s.end_date is not null and now() > s.end_date) then
    raise exception 'SURVEY_NOT_ACTIVE';
  end if;

  select faculty_id, course into pr from public.profiles where auth_user_id = v_uid;
  if s.audience_faculty_id is not null and pr.faculty_id is distinct from s.audience_faculty_id then
    raise exception 'NOT_IN_AUDIENCE';
  end if;
  if s.audience_course is not null and pr.course is distinct from s.audience_course then
    raise exception 'NOT_IN_AUDIENCE';
  end if;

  -- Bir foydalanuvchi — bir ovoz (unique cheklov)
  begin
    insert into public.survey_participation (survey_id, user_id) values (p_survey_id, v_uid);
  exception when unique_violation then
    raise exception 'ALREADY_VOTED';
  end;

  -- Javoblar foydalanuvchiga bog‘lanmagan alohida yozuvda saqlanadi
  insert into public.survey_responses (survey_id) values (p_survey_id) returning id into v_response;

  for q in select * from public.survey_questions where survey_id = p_survey_id order by display_order loop
    select e into a from jsonb_array_elements(p_answers) e where e ->> 'question_id' = q.id::text limit 1;

    if a is null then
      if q.is_required then raise exception 'ANSWER_REQUIRED:%', q.id; end if;
      continue;
    end if;

    if coalesce((a ->> 'declined')::boolean, false) then
      if not q.is_sensitive then raise exception 'DECLINE_NOT_ALLOWED:%', q.id; end if;
      insert into public.survey_answers (response_id, question_id, declined) values (v_response, q.id, true);
      continue;
    end if;

    if q.question_type in ('single', 'yes_no', 'scenario', 'multiple') then
      select coalesce(array_agg(distinct x::uuid), '{}') into v_opts
      from jsonb_array_elements_text(coalesce(a -> 'option_ids', '[]'::jsonb)) x;
      v_max := case when q.question_type = 'multiple' then coalesce((q.settings ->> 'max_choices')::int, 10) else 1 end;
      if cardinality(v_opts) = 0 then
        if q.is_required then raise exception 'ANSWER_REQUIRED:%', q.id; end if;
        continue;
      end if;
      if cardinality(v_opts) > v_max then raise exception 'TOO_MANY_OPTIONS:%', q.id; end if;
      if (select count(*) from public.survey_options o where o.question_id = q.id and o.id = any(v_opts)) <> cardinality(v_opts) then
        raise exception 'INVALID_OPTION:%', q.id;
      end if;
      if cardinality(v_opts) > 1 and exists (select 1 from public.survey_options o where o.id = any(v_opts) and o.is_decline) then
        raise exception 'INVALID_OPTION:%', q.id;
      end if;
      insert into public.survey_answers (response_id, question_id, option_id, declined)
      select v_response, q.id, o.id, o.is_decline from public.survey_options o where o.id = any(v_opts);

    elsif q.question_type in ('rating', 'slider') then
      v_value := (a ->> 'value')::numeric;
      if v_value is null then
        if q.is_required then raise exception 'ANSWER_REQUIRED:%', q.id; end if;
        continue;
      end if;
      if q.question_type = 'rating' and (v_value <> trunc(v_value) or v_value < 1 or v_value > coalesce((q.settings ->> 'max')::int, 5)) then
        raise exception 'INVALID_VALUE:%', q.id;
      end if;
      if q.question_type = 'slider' and (v_value < coalesce((q.settings ->> 'min')::numeric, 0) or v_value > coalesce((q.settings ->> 'max')::numeric, 100)) then
        raise exception 'INVALID_VALUE:%', q.id;
      end if;
      insert into public.survey_answers (response_id, question_id, numeric_value) values (v_response, q.id, v_value);

    elsif q.question_type = 'text' then
      v_text := btrim(coalesce(a ->> 'text', ''));
      if v_text = '' then
        if q.is_required then raise exception 'ANSWER_REQUIRED:%', q.id; end if;
        continue;
      end if;
      if char_length(v_text) > 2000 then raise exception 'INVALID_VALUE:%', q.id; end if;
      insert into public.survey_answers (response_id, question_id, answer_text) values (v_response, q.id, v_text);
    end if;
  end loop;

  return jsonb_build_object('ok', true);
end $$;

create or replace function public.get_survey_results(p_survey_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s record;
  k int := private.setting_int('min_group_size', 5);
  v_staff boolean := private.has_permission('surveys.manage');
  v_voted boolean := exists (select 1 from public.survey_participation where survey_id = p_survey_id and user_id = auth.uid());
  v_total int;
begin
  select * into s from public.surveys where id = p_survey_id;
  if not found or (s.status = 'draft' and not v_staff) then raise exception 'NOT_FOUND'; end if;
  -- Ochiq so‘rovnomada natijalar faqat ovoz bergandan keyin ko‘rinadi
  if not v_staff and not v_voted and not s.results_published then raise exception 'RESULTS_LOCKED'; end if;

  select count(*) into v_total from public.survey_responses where survey_id = p_survey_id;

  if not v_staff and v_total < k then
    return jsonb_build_object('survey_id', p_survey_id, 'title', s.title, 'suppressed', true,
      'min_group_size', k, 'total', null, 'questions', '[]'::jsonb, 'trend', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'survey_id', p_survey_id, 'title', s.title, 'status', s.status, 'suppressed', false,
    'small_sample', v_total < k, 'min_group_size', k, 'total', v_total,
    'trend', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'count', n) order by d)
                       from (select created_at::date as d, count(*) as n from public.survey_responses
                             where survey_id = p_survey_id group by 1) t), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'text', q.question_text, 'type', q.question_type, 'is_sensitive', q.is_sensitive,
        'settings', q.settings,
        'answered', (select count(distinct sa.response_id) from public.survey_answers sa where sa.question_id = q.id),
        'declined', (select count(distinct sa.response_id) from public.survey_answers sa where sa.question_id = q.id and sa.declined),
        'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.option_text, 'is_decline', o.is_decline,
                              'count', (select count(*) from public.survey_answers sa where sa.option_id = o.id))
                              order by o.display_order)
                             from public.survey_options o where o.question_id = q.id), '[]'::jsonb),
        'average', (select round(avg(sa.numeric_value), 2) from public.survey_answers sa
                    where sa.question_id = q.id and sa.numeric_value is not null),
        'distribution', case when q.question_type = 'rating' then
            (select jsonb_agg(jsonb_build_object('value', v, 'count',
               (select count(*) from public.survey_answers sa where sa.question_id = q.id and sa.numeric_value = v)) order by v)
             from generate_series(1, coalesce((q.settings ->> 'max')::int, 5)) v)
          when q.question_type = 'slider' then
            (select jsonb_agg(jsonb_build_object('value', b * 20, 'count',
               (select count(*) from public.survey_answers sa where sa.question_id = q.id
                  and sa.numeric_value >= b * 20 and (sa.numeric_value < (b + 1) * 20 or (b = 4 and sa.numeric_value <= 100)))) order by b)
             from generate_series(0, 4) b)
          end,
        'text_count', (select count(*) from public.survey_answers sa where sa.question_id = q.id and sa.answer_text is not null)
      ) order by q.display_order)
      from public.survey_questions q where q.survey_id = p_survey_id), '[]'::jsonb)
  );
end $$;

-- Ochiq javoblar: faqat xodimlar, faqat yetarli namuna bo‘lsa, tasodifiy tartibda
create or replace function public.admin_get_survey_text_answers(p_question_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  k int := private.setting_int('min_group_size', 5);
  v_count int;
begin
  if not private.has_permission('surveys.manage') then raise exception 'FORBIDDEN'; end if;
  select count(*) into v_count from public.survey_answers where question_id = p_question_id and answer_text is not null;
  perform private.log_audit('survey.text_answers_viewed', 'survey_question', p_question_id::text);
  if v_count < k then
    return jsonb_build_object('suppressed', true, 'min_group_size', k, 'answers', '[]'::jsonb);
  end if;
  return jsonb_build_object('suppressed', false, 'answers',
    (select jsonb_agg(answer_text order by random()) from public.survey_answers
     where question_id = p_question_id and answer_text is not null));
end $$;

create or replace function public.my_survey_participation()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select survey_id from public.survey_participation where user_id = auth.uid()
$$;

-- So‘rovnoma faollashtirilganda auditoriyaga bildirishnoma
create or replace function private.on_survey_activated()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status = 'draft') and not new.is_demo then
    insert into public.notifications (user_id, title, message, notification_type, link)
    select p.auth_user_id, 'Yangi so‘rovnoma e’lon qilindi', new.title, 'survey', '/kabinet/sorovnomalar/' || new.id::text
    from public.profiles p
    where p.account_status = 'active'
      and (new.audience_faculty_id is null or p.faculty_id = new.audience_faculty_id)
      and (new.audience_course is null or p.course = new.audience_course)
      and exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                  where ur.user_id = p.auth_user_id and r.name = 'student');
  end if;
  return new;
end $$;

create trigger surveys_notify after insert or update of status on public.surveys
  for each row execute function private.on_survey_activated();

create or replace function private.on_article_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into public.notifications (user_id, title, message, notification_type, link)
    select p.auth_user_id, 'Akademik halollik bo‘yicha yangi material joylandi', new.title, 'material',
           '/akademik-halollik/' || new.slug
    from public.profiles p
    where p.account_status = 'active'
      and exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
                  where ur.user_id = p.auth_user_id and r.name = 'student');
  end if;
  return new;
end $$;

create trigger articles_notify after insert or update of status on public.articles
  for each row execute function private.on_article_published();

-- ---------------------------------------------------------------------
-- Viktorina ("Akademik halollik bilimdoni")
-- ---------------------------------------------------------------------
create or replace function public.get_quiz(p_quiz_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare z record;
begin
  select * into z from public.quizzes where id = p_quiz_id;
  if not found or (z.status <> 'published' and not private.has_permission('quizzes.manage')) then
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object('id', z.id, 'title', z.title, 'description', z.description,
    'passing_score', z.passing_score, 'badge_name', z.badge_name,
    'questions', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'question_text', q.question_text,
                    'answer_options', q.answer_options, 'topic', q.topic) order by q.display_order)
                  from public.quiz_questions q where q.quiz_id = p_quiz_id), '[]'::jsonb));
end $$;

create or replace function public.check_quiz_answer(p_question_id uuid, p_answer int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q record;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select qq.* into q from public.quiz_questions qq join public.quizzes z on z.id = qq.quiz_id
  where qq.id = p_question_id and z.status = 'published';
  if not found then raise exception 'NOT_FOUND'; end if;
  return jsonb_build_object('correct', q.correct_answer = p_answer, 'correct_answer', q.correct_answer,
    'explanation', q.explanation);
end $$;

create or replace function public.submit_quiz(p_quiz_id uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  z record;
  v_total int; v_correct int; v_score int; v_level text; v_cert text := null;
  v_topics jsonb;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea; i int;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if jsonb_typeof(p_answers) <> 'object' then raise exception 'INVALID_ANSWERS'; end if;
  select * into z from public.quizzes where id = p_quiz_id and status = 'published';
  if not found then raise exception 'NOT_FOUND'; end if;

  select count(*),
         count(*) filter (where (p_answers ->> q.id::text) ~ '^[0-9]+$' and (p_answers ->> q.id::text)::int = q.correct_answer)
  into v_total, v_correct
  from public.quiz_questions q where q.quiz_id = p_quiz_id;

  if v_total = 0 then raise exception 'NOT_FOUND'; end if;
  v_score := round(100.0 * v_correct / v_total);
  v_level := case when v_score >= 90 then 'expert' when v_score >= 70 then 'good'
                  when v_score >= 50 then 'basic' else 'beginner' end;

  select coalesce(jsonb_agg(distinct q.topic), '[]'::jsonb) into v_topics
  from public.quiz_questions q
  where q.quiz_id = p_quiz_id and q.topic is not null
    and not ((p_answers ->> q.id::text) ~ '^[0-9]+$' and (p_answers ->> q.id::text)::int = q.correct_answer);

  if v_score >= z.passing_score then
    loop
      b := private.random_bytes(10);
      v_cert := 'HTC-';
      for i in 0..9 loop v_cert := v_cert || substr(alphabet, (get_byte(b, i) % 32) + 1, 1); end loop;
      exit when not exists (select 1 from public.quiz_results where certificate_code = v_cert);
    end loop;
  end if;

  insert into public.quiz_results (quiz_id, user_id, score, correct_count, total_count, level, certificate_code)
  values (p_quiz_id, auth.uid(), v_score, v_correct, v_total, v_level, v_cert);

  return jsonb_build_object('score', v_score, 'correct', v_correct, 'total', v_total, 'level', v_level,
    'passed', v_score >= z.passing_score, 'certificate_code', v_cert, 'badge_name', z.badge_name,
    'quiz_title', z.title, 'wrong_topics', v_topics);
end $$;

create or replace function public.verify_certificate(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('valid', true,
      'holder', p.first_name || ' ' || left(p.last_name, 1) || '.',
      'quiz_title', z.title, 'score', r.score, 'level', r.level, 'issued_at', r.completed_at)
    from public.quiz_results r
    join public.quizzes z on z.id = r.quiz_id
    join public.profiles p on p.auth_user_id = r.user_id
    where r.certificate_code = upper(btrim(p_code))
  ), jsonb_build_object('valid', false))
$$;

-- ---------------------------------------------------------------------
-- Talaba kabineti
-- ---------------------------------------------------------------------
create or replace function public.get_my_dashboard()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_ref text := private.my_user_ref();
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return (
    with mine as (
      select c.status from public.complaints c
      join public.complaint_identity_links l on l.complaint_id = c.id
      where l.user_id = auth.uid() or l.user_ref = v_ref)
    select jsonb_build_object(
      'complaints_total', (select count(*) from mine),
      'complaints_in_progress', (select count(*) from mine where status in
                                  ('received', 'preliminary_review', 'info_requested', 'under_investigation', 'reviewed')),
      'complaints_completed', (select count(*) from mine where status in ('confirmed', 'not_confirmed', 'closed')),
      'surveys_participated', (select count(*) from public.survey_participation where user_id = auth.uid()),
      'quiz_best_score', (select max(score) from public.quiz_results where user_id = auth.uid()),
      'unread_notifications', (select count(*) from public.notifications
                               where (user_id = auth.uid() or user_ref = v_ref) and not is_read)
    ));
end $$;

create or replace function public.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return jsonb_build_object(
    'generated_at', now(),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.auth_user_id = auth.uid()),
    'roles', (select coalesce(jsonb_agg(r.name), '[]'::jsonb) from public.user_roles ur
              join public.roles r on r.id = ur.role_id where ur.user_id = auth.uid()),
    'complaints', (select coalesce(jsonb_agg(public.get_my_complaint(c.id)), '[]'::jsonb) from public.get_my_complaints() c),
    'survey_participation', (select coalesce(jsonb_agg(jsonb_build_object('survey', s.title, 'date', sp.completed_at::date)), '[]'::jsonb)
                             from public.survey_participation sp join public.surveys s on s.id = sp.survey_id
                             where sp.user_id = auth.uid()),
    'survey_answers_note', 'So‘rovnoma javoblari profilingizga bog‘lanmagan holda saqlanadi, shuning uchun ularni eksport qilib bo‘lmaydi.',
    'quiz_results', (select coalesce(jsonb_agg(jsonb_build_object('quiz', z.title, 'score', r.score, 'level', r.level,
                       'certificate_code', r.certificate_code, 'date', r.completed_at)), '[]'::jsonb)
                     from public.quiz_results r join public.quizzes z on z.id = r.quiz_id where r.user_id = auth.uid()),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title, 'message', n.message,
                       'created_at', n.created_at)), '[]'::jsonb)
                      from public.notifications n where n.user_id = auth.uid() or n.user_ref = private.my_user_ref())
  );
end $$;

-- Hisobni o‘chirishdan oldin: murojaatlar bilan bog‘lanishni uzish (murojaatlar anonim qoladi)
create or replace function public.prepare_account_deletion()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ref text := private.my_user_ref(); v_links int;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  delete from public.complaint_identity_links where user_id = auth.uid() or user_ref = v_ref;
  get diagnostics v_links = row_count;
  delete from public.notifications where user_ref = v_ref;
  perform private.log_audit('account.deletion_requested', 'profile', auth.uid()::text, null,
    jsonb_build_object('unlinked_complaints', v_links));
  return jsonb_build_object('unlinked_complaints', v_links);
end $$;

-- ---------------------------------------------------------------------
-- Administrator: umumiy ko‘rsatkichlar va tahlil
-- ---------------------------------------------------------------------
create or replace function public.admin_dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_any_staff_permission() then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object(
    'users_total', (select count(*) from public.profiles where not is_demo),
    'complaints_new', (select count(*) from public.complaints where status = 'received' and not is_demo),
    'complaints_in_review', (select count(*) from public.complaints where not is_demo
                             and status in ('preliminary_review', 'info_requested', 'under_investigation', 'reviewed')),
    'complaints_completed', (select count(*) from public.complaints where not is_demo
                             and status in ('confirmed', 'not_confirmed', 'closed')),
    'avg_review_days', (select round(avg(extract(epoch from (resolved_at - created_at)) / 86400)::numeric, 1)
                        from public.complaints where resolved_at is not null and not is_demo),
    'surveys_active', (select count(*) from public.surveys where status = 'active'),
    'survey_participants', (select count(*) from public.survey_participation),
    'my_assigned_open', (select count(*) from public.complaints where assigned_reviewer_id = auth.uid()
                         and status not in ('confirmed', 'not_confirmed', 'closed'))
  );
end $$;

create or replace function public.admin_analytics(p_from date default null, p_to date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := coalesce(p_from, (now() - interval '12 months')::date);
  v_to   timestamptz := coalesce(p_to, current_date) + interval '1 day';
begin
  if not private.has_permission('analytics.view') then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object(
    'period', jsonb_build_object('from', v_from::date, 'to', (v_to - interval '1 day')::date),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object('month', m, 'received', received, 'confirmed', confirmed,
               'not_confirmed', not_confirmed, 'avg_days', avg_days) order by m)
      from (
        select to_char(date_trunc('month', c.created_at), 'YYYY-MM') as m,
               count(*) as received,
               count(*) filter (where c.decision = 'confirmed') as confirmed,
               count(*) filter (where c.decision = 'not_confirmed') as not_confirmed,
               round(avg(extract(epoch from (c.resolved_at - c.created_at)) / 86400)::numeric, 1) as avg_days
        from public.complaints c
        where not c.is_demo and c.created_at >= v_from and c.created_at < v_to
        group by 1) t), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('code', cc.code, 'title', cc.title, 'received', x.received,
               'confirmed', x.confirmed) order by x.received desc)
      from public.complaint_categories cc
      cross join lateral (
        select count(*) as received, count(*) filter (where c.decision = 'confirmed') as confirmed
        from public.complaints c where c.category_id = cc.id and not c.is_demo
          and c.created_at >= v_from and c.created_at < v_to) x
      where x.received > 0), '[]'::jsonb),
    'faculties', coalesce((
      select jsonb_agg(jsonb_build_object('faculty', coalesce(f.name, 'Ko‘rsatilmagan'), 'received', x.received,
               'confirmed', x.confirmed) order by coalesce(f.name, 'zzz'))
      from (select c.faculty_id, count(*) as received, count(*) filter (where c.decision = 'confirmed') as confirmed
            from public.complaints c where not c.is_demo and c.created_at >= v_from and c.created_at < v_to
            group by c.faculty_id) x
      left join public.faculties f on f.id = x.faculty_id), '[]'::jsonb),
    'efficiency', (select jsonb_build_object(
        'resolved', count(*) filter (where resolved_at is not null),
        'open', count(*) filter (where resolved_at is null),
        'avg_days', round(avg(extract(epoch from (resolved_at - created_at)) / 86400)::numeric, 1),
        'median_days', round((percentile_cont(0.5) within group (order by extract(epoch from (resolved_at - created_at)) / 86400))::numeric, 1))
      from public.complaints where not is_demo and created_at >= v_from and created_at < v_to),
    'surveys', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'status', s.status,
               'participants', (select count(*) from public.survey_participation sp where sp.survey_id = s.id))
               order by s.created_at desc)
      from public.surveys s where s.status <> 'draft' and not s.is_demo), '[]'::jsonb),
    'cheating_reasons', coalesce((
      select jsonb_agg(jsonb_build_object('option', o.option_text,
               'count', (select count(*) from public.survey_answers sa where sa.option_id = o.id)) order by o.display_order)
      from public.survey_options o join public.survey_questions q on q.id = o.question_id
      where q.analytics_key = 'cheating_reasons' and not o.is_decline), '[]'::jsonb),
    'trust', (select jsonb_build_object('average', round(avg(sa.numeric_value), 2), 'answers', count(*))
              from public.survey_answers sa join public.survey_questions q on q.id = sa.question_id
              where q.analytics_key = 'trust_level' and sa.numeric_value is not null),
    'education', jsonb_build_object(
      'quiz_attempts', (select count(*) from public.quiz_results where completed_at >= v_from and completed_at < v_to),
      'quiz_avg_score', (select round(avg(score), 1) from public.quiz_results where completed_at >= v_from and completed_at < v_to),
      'certificates', (select count(*) from public.quiz_results where certificate_code is not null
                       and completed_at >= v_from and completed_at < v_to),
      'articles_published', (select count(*) from public.articles where status = 'published'),
      'quiz_monthly', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'attempts', n) order by m)
                       from (select to_char(date_trunc('month', completed_at), 'YYYY-MM') as m, count(*) as n
                             from public.quiz_results where completed_at >= v_from and completed_at < v_to group by 1) t), '[]'::jsonb)
    )
  );
end $$;

create or replace function public.log_export(p_entity_type text, p_entity_id text, p_format text, p_contains_personal_data boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.has_permission('analytics.export') or private.has_permission('surveys.export')) then
    raise exception 'FORBIDDEN';
  end if;
  if p_format not in ('pdf', 'xlsx', 'csv') then raise exception 'INVALID_FORMAT'; end if;
  perform private.log_audit('data.exported', p_entity_type, p_entity_id, null,
    jsonb_build_object('format', p_format, 'personal_data', p_contains_personal_data));
end $$;

-- ---------------------------------------------------------------------
-- Administrator: foydalanuvchilar va rollar (shaxsiy ma’lumot ko‘rish audit qilinadi)
-- ---------------------------------------------------------------------
create or replace function public.admin_list_users(
  p_search text default null, p_faculty uuid default null, p_course int default null,
  p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not private.has_permission('users.view') then raise exception 'FORBIDDEN'; end if;
  perform private.log_audit('profiles.listed', 'profile', null, null,
    jsonb_build_object('search', v_search, 'faculty', p_faculty, 'course', p_course, 'offset', p_offset));
  return jsonb_build_object(
    'total', (select count(*) from public.profiles p
              where (v_search is null or p.first_name || ' ' || p.last_name || ' ' || p.email ilike '%' || v_search || '%')
                and (p_faculty is null or p.faculty_id = p_faculty)
                and (p_course is null or p.course = p_course)),
    'rows', coalesce((
      select jsonb_agg(row_to_json(t)) from (
        select p.auth_user_id as user_id, p.first_name, p.last_name, p.patronymic, p.email, p.phone, p.course,
               p.account_status, p.created_at, f.name as faculty, d.name as direction, g.group_name,
               (select coalesce(jsonb_agg(r.name), '[]'::jsonb) from public.user_roles ur
                join public.roles r on r.id = ur.role_id where ur.user_id = p.auth_user_id) as roles
        from public.profiles p
        left join public.faculties f on f.id = p.faculty_id
        left join public.directions d on d.id = p.direction_id
        left join public.academic_groups g on g.id = p.group_id
        where (v_search is null or p.first_name || ' ' || p.last_name || ' ' || p.email ilike '%' || v_search || '%')
          and (p_faculty is null or p.faculty_id = p_faculty)
          and (p_course is null or p.course = p_course)
        order by p.created_at desc
        limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) t), '[]'::jsonb)
  );
end $$;

create or replace function public.admin_list_staff()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.has_permission('roles.manage') or private.has_permission('complaints.assign')
          or private.has_permission('complaints.view_all')) then
    raise exception 'FORBIDDEN';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('user_id', p.auth_user_id, 'name', p.first_name || ' ' || p.last_name,
             'email', case when private.has_permission('roles.manage') then p.email end,
             'roles', x.roles) order by p.last_name)
    from public.profiles p
    join lateral (select jsonb_agg(r.name order by r.name) as roles from public.user_roles ur
                  join public.roles r on r.id = ur.role_id
                  where ur.user_id = p.auth_user_id and r.name <> 'student') x on x.roles is not null
  ), '[]'::jsonb);
end $$;

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text, p_grant boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_role uuid;
begin
  if not private.has_permission('roles.manage') then raise exception 'FORBIDDEN'; end if;
  select id into v_role from public.roles where name = p_role;
  if v_role is null then raise exception 'INVALID_ROLE'; end if;
  if not exists (select 1 from public.profiles where auth_user_id = p_user_id) then raise exception 'NOT_FOUND'; end if;

  if p_grant then
    insert into public.user_roles (user_id, role_id, assigned_by) values (p_user_id, v_role, auth.uid())
    on conflict (user_id, role_id) do nothing;
    insert into public.notifications (user_id, title, message, notification_type, link)
    values (p_user_id, 'Sizga yangi vakolat berildi', 'Platformada sizga yangi rol biriktirildi. Boshqaruv paneliga kirish uchun ikki bosqichli autentifikatsiyani yoqing.', 'system', '/admin');
  else
    if p_role = 'super_admin' and (select count(*) from public.user_roles where role_id = v_role) <= 1 then
      raise exception 'LAST_SUPER_ADMIN';
    end if;
    delete from public.user_roles where user_id = p_user_id and role_id = v_role;
  end if;
  perform private.log_audit(case when p_grant then 'role.granted' else 'role.revoked' end, 'user_role',
    p_user_id::text, null, jsonb_build_object('role', p_role));
end $$;

create or replace function public.admin_set_account_status(p_user_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_permission('users.manage') then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('active', 'suspended') then raise exception 'INVALID_STATUS'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'REASON_REQUIRED'; end if;
  if p_user_id = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  update public.profiles set account_status = p_status where auth_user_id = p_user_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform private.log_audit('profile.status_changed', 'profile', p_user_id::text, btrim(p_reason),
    jsonb_build_object('status', p_status));
end $$;

create or replace function public.admin_broadcast(p_title text, p_message text, p_type text default 'system',
  p_link text default null, p_faculty uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  if not private.has_permission('notifications.broadcast') then raise exception 'FORBIDDEN'; end if;
  if char_length(btrim(coalesce(p_title, ''))) < 3 or char_length(btrim(coalesce(p_message, ''))) < 3 then
    raise exception 'INVALID_MESSAGE';
  end if;
  if p_type not in ('survey', 'material', 'news', 'system') then raise exception 'INVALID_TYPE'; end if;
  insert into public.notifications (user_id, title, message, notification_type, link)
  select p.auth_user_id, left(btrim(p_title), 200), left(btrim(p_message), 1000), p_type, nullif(p_link, '')
  from public.profiles p
  where p.account_status = 'active' and (p_faculty is null or p.faculty_id = p_faculty);
  get diagnostics v_count = row_count;
  perform private.log_audit('notifications.broadcast', 'notification', null, null,
    jsonb_build_object('title', p_title, 'recipients', v_count, 'faculty', p_faculty));
  return v_count;
end $$;

-- Rol-ruxsat va sozlama o‘zgarishlarini audit qilish
create or replace function private.audit_table_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_audit(lower(tg_table_name) || '.' || lower(tg_op), tg_table_name,
    case when tg_op = 'DELETE' then null else coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'setting_key') end,
    null, jsonb_build_object('old', case when tg_op <> 'INSERT' then to_jsonb(old) end,
                             'new', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return coalesce(new, old);
end $$;

create trigger role_permissions_audit after insert or delete on public.role_permissions
  for each row execute function private.audit_table_change();
create trigger platform_settings_audit after insert or update on public.platform_settings
  for each row execute function private.audit_table_change();
create trigger static_pages_audit after update on public.static_pages
  for each row execute function private.audit_table_change();

-- ---------------------------------------------------------------------
-- Saqlash muddati (faqat service_role — retention-cleanup Edge Function orqali)
-- ---------------------------------------------------------------------
create or replace function public.retention_collect(p_dry_run boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_days int := private.setting_int('complaint_retention_days', 1095);
  v_ids uuid[];
  v_paths text[];
  v_notif int := 0;
begin
  select coalesce(array_agg(id), '{}') into v_ids from public.complaints
  where resolved_at is not null and resolved_at < now() - make_interval(days => v_days)
    and status in ('confirmed', 'not_confirmed', 'closed');
  select coalesce(array_agg(storage_path), '{}') into v_paths from public.complaint_attachments
  where complaint_id = any(v_ids);

  if not p_dry_run then
    delete from public.complaints where id = any(v_ids);
    delete from public.notifications where is_read and created_at < now() - interval '365 days';
    get diagnostics v_notif = row_count;
    insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
    values (null, 'retention.purged', 'complaint', null,
            jsonb_build_object('complaints', cardinality(v_ids), 'files', cardinality(v_paths), 'notifications', v_notif, 'days', v_days));
  end if;
  return jsonb_build_object('complaint_ids', to_jsonb(v_ids), 'storage_paths', to_jsonb(v_paths), 'retention_days', v_days);
end $$;
