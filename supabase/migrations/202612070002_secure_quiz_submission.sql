-- Server-side quiz grading. Correct answers remain in quiz_answer_keys and are never sent to browsers.
create or replace function public.submit_course_quiz(p_course_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_passing_score integer;
  v_max_attempts integer;
  v_attempt_no integer;
  v_question_count integer;
  v_answer_count integer;
  v_correct_count integer;
  v_score integer;
  v_passed boolean;
  v_completed_count integer;
  v_required_count integer;
  v_completed_at timestamptz := now();
begin
  if v_user_id is null then raise exception 'authentication_required'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception 'invalid_answers';
  end if;

  select c.passing_score, c.max_attempts
    into v_passing_score, v_max_attempts
  from public.courses c
  where c.id = p_course_id and c.is_published = true
    and public.can_access_course(c.id)
  for update;
  if not found then raise exception 'course_not_accessible'; end if;

  select count(*) into v_required_count
  from public.lessons l
  where l.course_id = p_course_id and l.is_published = true and l.is_required = true;
  select count(distinct lc.lesson_id) into v_completed_count
  from public.lesson_completions lc
  join public.lessons l on l.id = lc.lesson_id
  where lc.user_id = v_user_id and lc.course_id = p_course_id
    and l.is_published = true and l.is_required = true;
  if v_required_count = 0 or v_completed_count < v_required_count then
    raise exception 'all_lessons_must_be_completed';
  end if;

  select coalesce(max(qa.attempt_no), 0) + 1
    into v_attempt_no
  from public.quiz_attempts qa
  where qa.user_id = v_user_id and qa.course_id = p_course_id;
  if v_attempt_no > coalesce(v_max_attempts, 3) then
    raise exception 'quiz_attempt_limit_reached';
  end if;

  select count(*) into v_question_count
  from public.quiz_questions q where q.course_id = p_course_id;
  select count(distinct x.question_id) into v_answer_count
  from jsonb_to_recordset(p_answers) as x(question_id uuid, answer text)
  where x.answer in ('A','B','C','D');
  if v_question_count = 0 or v_answer_count <> v_question_count
     or jsonb_array_length(p_answers) <> v_question_count then
    raise exception 'all_questions_must_be_answered';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_answers) as x(question_id uuid, answer text)
    left join public.quiz_questions q
      on q.id = x.question_id and q.course_id = p_course_id
    where q.id is null
  ) then raise exception 'invalid_question'; end if;

  if exists (
    select 1
    from public.quiz_questions q
    left join public.quiz_answer_keys k on k.question_id = q.id
    where q.course_id = p_course_id and k.question_id is null
  ) then
    raise exception 'quiz_answer_key_incomplete';
  end if;

  select count(*) into v_correct_count
  from jsonb_to_recordset(p_answers) as x(question_id uuid, answer text)
  join public.quiz_questions q
    on q.id = x.question_id and q.course_id = p_course_id
  join public.quiz_answer_keys k
    on k.question_id = q.id and k.correct_option = x.answer;

  v_score := round((v_correct_count::numeric / v_question_count::numeric) * 100)::integer;
  v_passed := v_score >= coalesce(v_passing_score, 70);

  insert into public.quiz_attempts
    (user_id, course_id, score, passed, answers, attempt_no, completed_at)
  values
    (v_user_id, p_course_id, v_score, v_passed, p_answers, v_attempt_no, v_completed_at);

  return jsonb_build_object(
    'ok', true, 'score', v_score, 'passed', v_passed,
    'attempt_no', v_attempt_no,
    'passing_score', coalesce(v_passing_score, 70),
    'completed_at', v_completed_at
  );
end;
$function$;

revoke all on function public.submit_course_quiz(uuid, jsonb) from public;
revoke all on function public.submit_course_quiz(uuid, jsonb) from anon;
grant execute on function public.submit_course_quiz(uuid, jsonb) to authenticated;
