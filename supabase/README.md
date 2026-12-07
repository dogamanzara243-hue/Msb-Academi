# Supabase deployment notes

The browser application uses the Supabase project configured in `js/1-config.js`. Only the publishable key belongs in browser code. Keep service-role keys, HMAC secrets and Telegram credentials in Supabase Edge Function secrets.

## SQL migrations

Run these files in the Supabase SQL Editor, in filename order, before testing the matching frontend changes:

1. `migrations/202612070001_complete_lesson.sql`
   - Adds the authenticated `complete_lesson(p_course_id, p_lesson_id)` RPC.
   - Checks course access and published lesson state.
   - Records lesson completion and enforces the per-course daily quota using the Europe/Istanbul date.
2. `migrations/202612070002_secure_quiz_submission.sql`
   - Adds the authenticated `submit_course_quiz(p_course_id, p_answers)` RPC.
   - Reads correct answers from `quiz_answer_keys` on the server.
   - Validates lesson completion, submitted question IDs, and remaining attempts.
   - Stores the score and pass result in `quiz_attempts`.

The quiz migration expects `quiz_answer_keys(question_id, correct_option)` and `quiz_attempts(user_id, course_id, score, passed, attempt_no, completed_at)`. Confirm those exact columns exist in the project before applying. The frontend intentionally requests only question text and options; it does not fetch answer keys.

## Edge Functions

The frontend invokes:
- `identity-login` for T.C. / Sicil + password sign-in.
- `provision-user` for administrator-created accounts.
- `telegram-notify` for administrator-triggered Telegram notifications.

Keep JWT verification enabled for `provision-user` and `telegram-notify`. `identity-login` is called before a user has a session and therefore has JWT verification disabled; it must validate identity, password, allowlist status and rate limits internally.

## Before production

- Restrict each function's CORS allowlist to the actual GitHub Pages origin.
- Confirm rate limiting uses a trusted client IP source and add abuse protection.
- Test account provisioning, login, lesson quota concurrency, quiz attempt limits, certificate issuance and public QR verification with test accounts.
- Do not merge the integration branch into `main` until the SQL migrations and end-to-end tests have passed.
