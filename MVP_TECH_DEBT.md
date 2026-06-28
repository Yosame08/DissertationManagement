# MVP Technical Debt

## Homegrown CSV Parsing

Cause: Keep the MVP dependency set small and make the manual student entry UI reuse the exact same student import API path by generating CSV client-side.

Compromise: `backend/src/imports.js` uses a lightweight custom CSV parser and validator instead of a mature CSV library.

Risk: The parser intentionally covers the MVP import shape but does not handle more complex CSV cases such as multiline quoted fields.

Optimization guide: Replace the parser with a well-tested CSV library while preserving the shared validation/persistence service boundary.

## Thin Integration Coverage

Cause: The MVP prioritized an end-to-end working implementation over adding automated backend/frontend integration tests.

Compromise: Validation currently depends on targeted manual/runtime checks plus a frontend production build.

Risk: Regressions in auth cookies, file upload state rules, and cross-role authorization could slip through during future changes.

Optimization guide: Add API integration tests for auth/import/assignment/report/finalization flows and one browser-level happy-path smoke test.

## Local Filesystem Report Storage

Cause: The PRD keeps storage simple for local demoability.

Compromise: Reports are stored only as current files on the backend filesystem, with one row per `(student_id, type)` and no version history.

Risk: Replaced files are deleted, storage is tied to one machine, and operational safeguards such as antivirus scanning or external object storage are absent.

Optimization guide: Move report storage behind a storage adapter, add version retention if needed, and introduce safer file processing before production use.

## Opportunistic Session Cleanup

Cause: The MVP keeps session handling minimal and database-backed without background workers.

Compromise: Expired sessions are rejected and some cleanup happens during login/auth flows, but there is no scheduled purge job.

Risk: Expired session rows can accumulate over time in longer-lived environments.

Optimization guide: Add a small scheduled cleanup job or database task to purge expired sessions regularly.
