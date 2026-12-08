-- =====================================================================
-- HALOL TA’LIM — 2-migratsiya: ruxsat yordamchilari
-- =====================================================================
-- Tamoyil: hamma narsa yopiq, faqat aniq ruxsat berilgan amallar ochiq.
-- Jadvallarni o‘qish/yozish qoidalari serverdagi siyosat xaritasida (netlify/functions/lib/policies.ts)
-- aynan shu funksiyalar orqali tekshiriladi. Frontendda element yashirilishi xavfsizlik hisoblanmaydi.

-- ---------------------------------------------------------------------
-- Yordamchi funksiyalar (private sxemada, API orqali chaqirib bo‘lmaydi)
-- ---------------------------------------------------------------------
create or replace function private.setting(_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select setting_value from public.platform_settings where setting_key = _key
$$;

create or replace function private.setting_int(_key text, _default int)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select (setting_value #>> '{}')::int from public.platform_settings where setting_key = _key), _default)
$$;

create or replace function private.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.account_status = 'active' from public.profiles p where p.auth_user_id = auth.uid()), false)
$$;

-- Xodimlar uchun ikki bosqichli autentifikatsiya (AAL2) talab qilinadi
create or replace function private.mfa_satisfied()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or coalesce((select (setting_value #>> '{}')::boolean
                   from public.platform_settings where setting_key = 'require_admin_mfa'), true) = false
$$;

create or replace function private.has_role(_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.name = _role)
$$;

-- Asosiy ruxsat tekshiruvi: rol orqali ruxsat + faol hisob + MFA
create or replace function private.has_permission(_perm text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and exists (
       select 1 from public.user_roles ur
       join public.role_permissions rp on rp.role_id = ur.role_id
       join public.permissions p on p.id = rp.permission_id
       where ur.user_id = auth.uid() and p.permission_name = _perm)
     and private.is_active_user()
     and private.mfa_satisfied()
$$;

create or replace function private.has_any_staff_permission()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and exists (
       select 1 from public.user_roles ur
       join public.roles r on r.id = ur.role_id
       join public.role_permissions rp on rp.role_id = ur.role_id
       where ur.user_id = auth.uid() and r.name <> 'student')
     and private.is_active_user()
     and private.mfa_satisfied()
$$;

-- Himoyalangan identifikator: HMAC-SHA256(user_id, APP_SECRET dan olingan kalit).
-- Server hisoblab tranzaksiyaga o‘rnatadi; kalit bazada saqlanmaydi.
create or replace function private.my_user_ref()
returns text language sql stable set search_path = '' as $$
  select case when auth.uid() is null then null
              else nullif(current_setting('app.user_ref', true), '') end
$$;

create or replace function private.owns_complaint(_cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.complaint_identity_links l
    where l.complaint_id = _cid
      and (l.user_id = auth.uid() or l.user_ref = private.my_user_ref()))
$$;

create or replace function private.staff_can_view_complaint(_cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_permission('complaints.view_all')
      or (private.has_permission('complaints.view_assigned')
          and exists (select 1 from public.complaints c
                      where c.id = _cid and c.assigned_reviewer_id = auth.uid()))
$$;

create or replace function private.log_audit(
  _action text, _entity_type text, _entity_id text,
  _reason text default null, _metadata jsonb default '{}'::jsonb, _anonymous boolean default false)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, reason, metadata)
  values (case when _anonymous then null else auth.uid() end, _action, _entity_type, _entity_id, _reason, coalesce(_metadata, '{}'::jsonb))
$$;

create or replace function private.try_uuid(_v text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return _v::uuid;
exception when others then
  return null;
end $$;
