-- Secure certificate issuance and narrowly scoped public QR verification.
-- The browser never inserts certificate records and public verification never exposes user IDs or identity data.
-- A course must have a positive, explicitly configured certificate validity period.

do $migration$
begin
  if exists (
    select 1 from public.courses
    where validity_days is null or validity_days < 1
  ) then
    raise exception 'courses_validity_days_must_be_set_before_migration';
  end if;
end;
$migration$;

alter table public.courses
  alter column validity_days set not null;

do $constraint$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'courses_validity_days_positive'
      and conrelid = 'public.courses'::regclass
  ) then
    alter table public.courses
      add constraint courses_validity_days_positive check (validity_days >= 1);
  end if;
end;
$constraint$;

create or replace function public.issue_course_certificate(p_course_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_course public.courses%rowtype;
  v_profile public.profiles%rowtype;
  v_existing public.certificates%rowtype;
  v_attempt public.quiz_attempts%rowtype;
  v_certificate public.certificates%rowtype;
  v_certificate_no text;
  v_start_date date := (now() at time zone 'Europe/Istanbul')::date;
  v_end_date date;
  v_validity_period text;
begin
  if v_user_id is null then
    raise exception 'authentication_required';
  end if;

  select * into v_course
  from public.courses c
  where c.id = p_course_id
    and c.is_published = true
    and public.can_access_course(c.id);
  if not found then
    raise exception 'course_not_accessible';
  end if;
  if v_course.validity_days is null or v_course.validity_days < 1 then
    raise exception 'course_validity_days_required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_course_id::text, 0)
  );

  select * into v_existing
  from public.certificates cert
  where cert.user_id = v_user_id
    and cert.course_id = p_course_id
  order by cert.issue_date desc, cert.created_at desc
  limit 1;
  if found then
    return pg_catalog.jsonb_build_object(
      'id', v_existing.id,
      'certificate_no', v_existing.certificate_no,
      'user_id', v_existing.user_id,
      'course_id', v_existing.course_id,
      'course_title', v_existing.course_title,
      'full_name', v_existing.full_name,
      'identity_type', v_existing.identity_type,
      'identity_last4', v_existing.identity_last4,
      'start_date', v_existing.start_date,
      'end_date', v_existing.end_date,
      'issue_date', v_existing.issue_date,
      'validity_period', v_existing.validity_period,
      'signatory_name', v_existing.signatory_name,
      'authority_title', v_existing.authority_title,
      'status', v_existing.status
    );
  end if;

  select * into v_attempt
  from public.quiz_attempts qa
  where qa.user_id = v_user_id
    and qa.course_id = p_course_id
    and qa.passed = true
  order by qa.completed_at desc
  limit 1;
  if not found then
    raise exception 'passed_quiz_required';
  end if;

  select * into v_profile
  from public.profiles p
  where p.id = v_user_id
    and p.is_active = true;
  if not found or v_profile.identity_type not in ('tc', 'sicil') then
    raise exception 'active_profile_required';
  end if;

  v_end_date := v_start_date + v_course.validity_days;
  v_validity_period := v_course.validity_days::text || ' gün';

  v_certificate_no := 'MSB-' || pg_catalog.to_char(v_start_date, 'YYYY')
    || '-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.certificates (
    certificate_no, user_id, course_id, course_title, full_name,
    identity_type, identity_last4, start_date, end_date, issue_date,
    validity_period, signatory_name, authority_title, status
  ) values (
    v_certificate_no, v_user_id, p_course_id, v_course.title, v_profile.full_name,
    v_profile.identity_type, v_profile.identity_last4, v_start_date, v_end_date, v_start_date,
    v_validity_period, v_course.cert_signer_name, v_course.cert_signer_title, 'valid'
  )
  returning * into v_certificate;

  return pg_catalog.jsonb_build_object(
    'id', v_certificate.id,
    'certificate_no', v_certificate.certificate_no,
    'user_id', v_certificate.user_id,
    'course_id', v_certificate.course_id,
    'course_title', v_certificate.course_title,
    'full_name', v_certificate.full_name,
    'identity_type', v_certificate.identity_type,
    'identity_last4', v_certificate.identity_last4,
    'start_date', v_certificate.start_date,
    'end_date', v_certificate.end_date,
    'issue_date', v_certificate.issue_date,
    'validity_period', v_certificate.validity_period,
    'signatory_name', v_certificate.signatory_name,
    'authority_title', v_certificate.authority_title,
    'status', v_certificate.status
  );
end;
$function$;

revoke all on function public.issue_course_certificate(uuid) from public;
revoke all on function public.issue_course_certificate(uuid) from anon;
grant execute on function public.issue_course_certificate(uuid) to authenticated;

create or replace function public.verify_certificate(p_certificate_no text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_certificate public.certificates%rowtype;
  v_status text;
begin
  if p_certificate_no is null or pg_catalog.length(pg_catalog.btrim(p_certificate_no)) < 6
     or pg_catalog.length(pg_catalog.btrim(p_certificate_no)) > 80 then
    return pg_catalog.jsonb_build_object('found', false);
  end if;

  select * into v_certificate
  from public.certificates cert
  where cert.certificate_no = pg_catalog.btrim(p_certificate_no)
  limit 1;

  if not found then
    return pg_catalog.jsonb_build_object('found', false);
  end if;

  v_status := case
    when v_certificate.status = 'revoked' then 'revoked'
    when v_certificate.end_date < (now() at time zone 'Europe/Istanbul')::date then 'expired'
    else v_certificate.status
  end;

  return pg_catalog.jsonb_build_object(
    'found', true,
    'certificate_no', v_certificate.certificate_no,
    'course_id', v_certificate.course_id,
    'course_title', v_certificate.course_title,
    'full_name', v_certificate.full_name,
    'issue_date', v_certificate.issue_date,
    'start_date', v_certificate.start_date,
    'end_date', v_certificate.end_date,
    'validity_period', v_certificate.validity_period,
    'signatory_name', v_certificate.signatory_name,
    'authority_title', v_certificate.authority_title,
    'status', v_status
  );
end;
$function$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;
