-- Msb-Academi: server-side lesson completion and per-course daily quota.
-- Run this migration in Supabase SQL Editor before enabling lesson completion in production.
create or replace function public.complete_lesson(p_course_id uuid, p_lesson_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_daily_limit integer;
  v_usage_date date := (now() at time zone 'Europe/Istanbul')::date;
  v_completed_count integer;
  v_completion_id uuid;
begin
  if v_user_id is null then
    raise exception 'authentication_required';
  end if;

  select c.daily_limit
    into v_daily_limit
  from public.courses c
  where c.id = p_course_id
    and c.is_published = true
    and public.can_access_course(c.id);

  if v_daily_limit is null then
    raise exception 'course_not_accessible';
  end if;

  if not exists (
    select 1 from public.lessons l
    where l.id = p_lesson_id
      and l.course_id = p_course_id
      and l.is_published = true
  ) then
    raise exception 'lesson_not_available';
  end if;

  insert into public.lesson_completions
    (user_id, course_id, lesson_id, usage_date)
  values
    (v_user_id, p_course_id, p_lesson_id, v_usage_date)
  on conflict (user_id, lesson_id) do nothing
  returning id into v_completion_id;

  if v_completion_id is null then
    select coalesce(d.completed_count, 0)
      into v_completed_count
    from public.daily_course_usage d
    where d.user_id = v_user_id
      and d.course_id = p_course_id
      and d.usage_date = v_usage_date;

    return jsonb_build_object(
      'ok', true,
      'already_completed', true,
      'completed_count', coalesce(v_completed_count, 0),
      'daily_limit', v_daily_limit
    );
  end if;

  insert into public.daily_course_usage
    (user_id, course_id, usage_date, completed_count, updated_at)
  values
    (v_user_id, p_course_id, v_usage_date, 1, now())
  on conflict (user_id, course_id, usage_date)
  do update set
    completed_count = public.daily_course_usage.completed_count + 1,
    updated_at = now()
  where public.daily_course_usage.completed_count < v_daily_limit
  returning completed_count into v_completed_count;

  if v_completed_count is null then
    raise exception 'daily_limit_reached';
  end if;

  return jsonb_build_object(
    'ok', true,
    'already_completed', false,
    'completed_count', v_completed_count,
    'daily_limit', v_daily_limit
  );
end;
$function$;

revoke all on function public.complete_lesson(uuid, uuid) from public;
revoke all on function public.complete_lesson(uuid, uuid) from anon;
grant execute on function public.complete_lesson(uuid, uuid) to authenticated;
