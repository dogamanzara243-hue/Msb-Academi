# Supabase deployment notes

Apply migrations in this order in the Supabase SQL Editor:

1. `202612070001_complete_lesson.sql` — server-side lesson completion and per-course daily quota.
2. `202612070002_secure_quiz_submission.sql` — server-side quiz grading; answer keys stay in `quiz_answer_keys`.
3. `202612080001_secure_certificate_issuance_and_verification.sql` — server-side certificate issuance and limited public QR verification.

The migrations were aligned to the schema details supplied for this project:

- `quiz_answer_keys(question_id, correct_option)`
- `quiz_attempts(user_id, course_id, score, passed, answers, attempt_no, completed_at)`
- `certificates(certificate_no, user_id, course_id, course_title, full_name, identity_type, identity_last4, start_date, end_date, issue_date, validity_period, signatory_name, authority_title, status)`
- Certificate status values: `valid`, `revoked`, `expired`.
- Every course must have `validity_days` set to an integer of at least 1; `NULL`, zero, and negative values are rejected. Certificates expire after that many days; indefinite certificates are not supported.
- Lesson completion checks only published lessons marked `is_required = true`.

The supplied `quiz_questions` schema confirms `option_a` through `option_d`, `order_no`, and `created_at`; the frontend's four-option query and created-time ordering match those columns. The browser must never receive `quiz_answer_keys`.

## Edge Functions

- `identity-login`: Verify JWT OFF; validates the identity allowlist and signs in through Supabase Auth.
- `provision-user`: Verify JWT ON; only a `super_admin` can provision an account.
- `telegram-notify`: Verify JWT ON; only a `super_admin` can send notifications.

Set the required secrets in Supabase Edge Function secrets. Never place the service-role key, identity HMAC secret, or Telegram bot token in frontend files.

## Before production

- Restrict Edge Function CORS to the final GitHub Pages origin; do not leave wildcard CORS.
- Review the deployed Edge Function source and rate-limit behavior.
- Test civilian TC and institutional sicil login, account provisioning, session restore, and sign-out.
- Test per-course daily quotas, including repeated lesson completion and concurrent requests.
- Test quiz submission, attempt limits, and answer-key confidentiality.
- Test certificate issue/revoke/expiry and public QR verification using an anonymous browser session.
- Verify support inbox, admin reports, pagination, PDF export, and mobile layout.
- Confirm all RLS policies and grants against the deployed schema.
- Keep the integration branch in a draft PR until the migration and end-to-end checks pass.
