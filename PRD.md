# Dissertation Management System PRD

## 1. Product Scope

This MVP implements a dissertation management workflow for three roles:

- One admin account is seeded directly into PostgreSQL for repeatable local demos. The admin imports student and teacher accounts from CSV files, assigns students to responsible teachers, and monitors all records.
- Student submits or replaces the progress report and final report only after being assigned to a responsible teacher and before the record is finalized.
- Teacher reviews assigned students, enters one final dissertation grade, and finalizes the record.

The frontend uses Vue.js only as the UI framework. The backend uses Node.js to expose APIs and PostgreSQL is the real database.

Grading is modeled as one final dissertation/course grade per student record. The progress report and final report are submission milestones; they are not graded separately in this MVP.

## 2. OKRs

### Objective 1: Complete the dissertation workflow from account setup to finalized grade

Key results:

- A reset script can recreate a clean demo state with one seeded admin account.
- Admin can import student accounts from CSV with initial plaintext passwords that are hashed during import.
- Admin can import teacher accounts from CSV with initial plaintext passwords that are hashed during import.
- Admin can assign each student to one responsible teacher.
- Student can submit and replace one progress report and one final report after teacher assignment.
- Teacher can enter one final grade for assigned students.
- Teacher can finalize a student record once the final grade is ready.
- Finalized records prevent further student report replacement and teacher grade changes.
- The MVP does not support separate grades for progress and final reports.

### Objective 2: Make dissertation status visible and auditable for admin users

Key results:

- Admin can view every student with teacher assignment, progress report status, final report status, final grade, and finalized status.
- Admin can filter the overview by teacher and status.
- The system records the first upload time for each report so late submissions can be identified.
- The system records the latest upload time for each report so report replacement is visible.

### Objective 3: Demonstrate practical Vue.js, Node.js, and PostgreSQL understanding

Key results:

- Vue pages are organized by role and route.
- Node.js APIs enforce role boundaries and finalized-state rules.
- PostgreSQL stores normalized accounts, profiles, assignments, reports, and final grading data.
- Passwords are stored only as password hashes.
- The project includes setup instructions, environment examples, and a database migration.

## 3. Roles And Permissions

### Admin

- Can import students from CSV.
- Can import teachers from CSV.
- Can assign or reassign students before finalization.
- Can view all students and all workflow statuses.
- Cannot edit a finalized grade directly in the MVP.

### Student

- Can log in with an account imported from CSV.
- Can view their own report status.
- Can submit or replace progress report only after a teacher has been assigned and before finalization.
- Can submit or replace final report only after a teacher has been assigned and before finalization.
- Cannot replace reports after finalization.

### Teacher

- Can view only students assigned to them.
- Can view report submission status for assigned students.
- Can enter or update the final grade before finalization.
- Can finalize assigned student records.
- Cannot grade or finalize students assigned to another teacher.

## 4. Functional Requirements

### Authentication

- Users log in with username and password.
- `users.password_hash` stores hashed passwords only.
- Accounts have one role: `admin`, `teacher`, or `student`.
- Public registration is not supported.
- Authentication uses HttpOnly cookie sessions backed by PostgreSQL.
- JWT and browser `localStorage` token storage are out of scope for this MVP.
- On successful login, the backend creates a random session token, stores only its hash in PostgreSQL, and sends the raw token in an HttpOnly cookie named `dms_session`.
- Session cookies use `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure=true` in production. Local development may use `Secure=false`.
- Session lifetime is 8 hours from login. Expired sessions are rejected and may be removed by cleanup code.
- Logout deletes the current database session and clears the `dms_session` cookie.
- `GET /auth/me` returns the current logged-in user so the Vue app can restore role-aware UI state after a browser refresh.
- Backend APIs enforce authentication and role authorization. Frontend route guards and disabled controls are UX helpers only, not security boundaries.
- Disabled users cannot create new sessions, and existing sessions for disabled users are rejected.
- Cross-origin development requests from the Vue app must use `credentials: 'include'`; the Node.js API must enable CORS credentials for the configured frontend origin.

### Bootstrap And Demo Reset

- A local `db:reset` script is required for repeated demos.
- `db:reset` fully removes application data, deletes uploaded report files, reruns database migrations, and seeds exactly one admin account.
- The implementation may achieve the reset by dropping and recreating the application schema or by truncating all application tables with identity reset, but the observable result must be a clean database with no residual application rows.
- The seeded admin account is stored only in `users`; there is no separate `admins` table in the MVP.
- Admin seed credentials come from environment variables `SEED_ADMIN_USERNAME` and `SEED_ADMIN_PASSWORD`, with documented local-development defaults.
- Student and teacher demo data are not seeded directly into the database; they are imported through admin CSV endpoints after login.
- Uploaded report files under the configured upload directory must also be removed by `db:reset` so repeated demos do not keep stale files after the database is cleared.

### CSV Import Rules

- Student and teacher imports use UTF-8 CSV files with a required header row.
- Each import request is all-or-nothing. If any row fails validation, the entire file is rejected and no rows from that file are committed.
- Database-generated fields such as `id`, `created_at`, and `updated_at` are not accepted from CSV.
- `password_hash` is never accepted from CSV. The CSV contains a plaintext `password` column, and the backend computes `password_hash` during import.
- `role` is included in CSV to mirror the `users` data model. Every row in `/admin/import/students` must have `role=student`; every row in `/admin/import/teachers` must have `role=teacher`.
- Blank trailing lines may be ignored. Non-blank rows with missing required fields are rejected.
- Uniqueness checks apply both within the uploaded file and against existing database data.

Student CSV columns, in order:

- `username`
- `password`
- `role`
- `is_active`
- `student_number`
- `name`
- `email`
- `program`

Teacher CSV columns, in order:

- `username`
- `password`
- `role`
- `is_active`
- `staff_number`
- `name`
- `email`
- `department`

CSV validation rules:

- `username`, `password`, `role`, and the role-specific identifier column are required on every non-blank row.
- `password` is the initial plaintext password distributed to the teacher or student for login.
- `is_active` accepts `true`, `false`, `1`, or `0`.
- `email` is optional, but when present it must be unique.
- `student_number` is unique for students.
- `staff_number` is unique for teachers when present.
- Leading and trailing whitespace is trimmed before validation and insert.
- On CSV validation failure, the backend returns only the first invalid row to keep the MVP response simple and actionable.
- CSV validation errors must identify the CSV line number from the original uploaded file, counting the header as line 1.
- CSV validation errors must identify the offending column name or names.

### Admin Features

- Import students from CSV.
- Import teachers from CSV.
- View imported student records.
- View imported teacher records.
- Assign one or more students to a teacher.
- View dashboard statistics:
  - total students
  - unassigned students
  - students with progress report uploaded
  - students with final report uploaded
  - finalized records
- View all student records in a table.

### Student Features

- View progress report submission status.
- View final report submission status.
- Upload or replace progress report only after teacher assignment.
- Upload or replace final report only after teacher assignment.
- See first upload time and latest upload time.
- See final grade and finalized status after teacher action.

### Teacher Features

- View assigned students.
- See each assigned student's progress and final report status.
- Download submitted report files.
- Enter or update one final grade from 0 to 100 after the final report has been uploaded and before finalization.
- Finalize a record after the final report and final grade are present.

## 5. Frontend Requirements

### Frontend Stack

- Vue 3
- Vite
- Vue Router
- Plain CSS or lightweight local styles

Pinia is optional. The MVP can use local component state and API calls until shared state becomes necessary.

### Pages

- `/login`
- `/admin`
- `/admin/students`
- `/admin/teachers`
- `/admin/assignments`
- `/admin/overview`
- `/student`
- `/teacher`

The admin pages may also be implemented as tabs inside one dashboard if that keeps the MVP simpler.

### UI Expectations

- The first implementation prioritizes clean modular code and a neutral, low-color interface over decorative styling.
- Use simple Vue components and local state first; do not add a UI component library for this MVP.
- Use CSV upload controls on the student and teacher admin pages.
- Use tables for student and teacher management.
- Use status badges for unassigned, assigned, report uploaded, ready to grade, and finalized states.
- Use file inputs for student report uploads.
- Disable edit controls when a record is finalized.
- Show form validation errors for missing required fields and invalid grade values.
- Show CSV import result summaries and the first line-specific validation error returned by the backend, including the line number and column names.
- API calls that depend on the login session must include browser credentials.
- The frontend must treat server-side `401`, `403`, and `409` responses as authoritative even if local UI state says an action should be available.

## 6. Backend Requirements

### Backend Stack

- Node.js
- Express
- `pg` PostgreSQL driver
- bcrypt or bcryptjs for password hashing
- multer for report uploads

### API Design

- Read APIs use resource-oriented `GET` endpoints.
- Workflow-changing APIs use explicit action endpoints for import, grading, and finalization.
- All JSON APIs use `application/json` unless the endpoint uploads a file, in which case it uses `multipart/form-data`.

### Auth APIs

`POST /auth/login`

- Request body: `{ "username": string, "password": string }`
- Success: `200 OK`, sets the `dms_session` cookie, returns `{ "user": { "id", "username", "role" } }`
- Failure: `401 Unauthorized` for invalid credentials or inactive users

`GET /auth/me`

- No request body
- Success: `200 OK`, returns the current session user as `{ "user": { "id", "username", "role" } }`
- Used by the Vue app on startup and refresh to recover the active session and route by role
- Failure: `401 Unauthorized` when no valid session exists

`POST /auth/logout`

- No request body
- Success: `204 No Content`, deletes the active session row and clears the cookie

### Admin APIs

`GET /admin/students`

- Optional query params: `assignmentStatus=assigned|unassigned`
- Success: `200 OK`, returns `{ "students": [...] }`
- Each student row includes student identity data plus current assignment summary if present

`GET /admin/teachers`

- Success: `200 OK`, returns `{ "teachers": [...] }`
- Each teacher row includes teacher identity data and current assigned student count

`POST /admin/import/students`

- Content type: `multipart/form-data`
- File field name: `file`
- Success: `201 Created`, returns `{ "insertedCount": number }`
- Behavior: validates the whole CSV, hashes the `password` field for every row, inserts into `users` and `students` inside one transaction
- Validation failure: `400 Bad Request`, returns `{ "message": string, "error": { "line": number, "columns": string[], "message": string } }` for the first invalid CSV row

`POST /admin/import/teachers`

- Content type: `multipart/form-data`
- File field name: `file`
- Success: `201 Created`, returns `{ "insertedCount": number }`
- Behavior: validates the whole CSV, hashes the `password` field for every row, inserts into `users` and `teachers` inside one transaction
- Validation failure: `400 Bad Request`, returns `{ "message": string, "error": { "line": number, "columns": string[], "message": string } }` for the first invalid CSV row

`POST /admin/assignments`

- Request body: `{ "teacherId": number, "studentIds": number[] }`
- Success: `200 OK`, returns `{ "updatedCount": number, "assignments": [...] }`
- Behavior: assigns or reassigns each listed student to the selected teacher, except finalized records which must be rejected
- Reassignment preserves any existing non-finalized `final_grade` so the newly assigned teacher can review, revise, and finalize it

`GET /admin/overview`

- Optional query params: `teacherId`, `status=unassigned|assigned|progress_uploaded|final_uploaded|ready_to_grade|finalized`
- Success: `200 OK`
- Response shape:
  - `summary`: total students, unassigned students, progress uploaded, final uploaded, finalized records
  - `rows`: one row per student including teacher assignment, report statuses, timestamps, final grade, and finalization state

### Student APIs

`GET /student/me`

- No request body
- Success: `200 OK`
- Returns the logged-in student's profile, assignment summary, progress report metadata, final report metadata, final grade, and finalization state

`POST /student/reports`

- Content type: `multipart/form-data`
- Form fields:
  - `type`: `progress` or `final`
  - `file`: uploaded document
- Success: `200 OK`, returns the updated report metadata row
- Behavior: allowed only after the student has been assigned to a teacher
- Behavior: creates or replaces the current report for that type, preserving `first_uploaded_at`
- Behavior: replacing the final report before finalization clears any existing non-finalized `final_grade` so the teacher must review the latest file again

### Teacher APIs

`GET /teacher/students`

- Optional query params: `status=ready_to_grade|finalized`
- Success: `200 OK`, returns `{ "students": [...] }`
- Each row includes student profile data, report statuses, report ids for download, final grade, and finalized state

`PATCH /teacher/students/:studentId/grade`

- Request body: `{ "finalGrade": number }`
- Success: `200 OK`, returns the updated assignment row
- Behavior: allowed only for the assigned teacher, only after the final report exists, and only before finalization

`POST /teacher/students/:studentId/finalize`

- No request body
- Success: `200 OK`, returns the updated assignment row
- Behavior: allowed only for the assigned teacher when both the final report and final grade are present

### File API

`GET /reports/:reportId/download`

- No request body
- Success: `200 OK`, streams the report file
- Authorization: admin can download any report, teachers can download reports for assigned students only, students can download only their own reports if the student download UI is implemented

### API Error Rules

- `401 Unauthorized`: no valid login session.
- `403 Forbidden`: valid session but the user role or ownership does not allow the action.
- `400 Bad Request`: missing required fields, invalid CSV headers, invalid CSV row values, invalid grade values, invalid report type, or invalid file upload.
- `404 Not Found`: requested student, teacher, assignment, or report does not exist or is not visible to the current user.
- `409 Conflict`: action conflicts with workflow state or unique data already stored, such as uploading before teacher assignment, changing a finalized record, finalizing without a final report, finalizing without a grade, assigning a finalized student, or importing a username or identifier that already exists.

### File Upload Rules

- Report files are stored on the backend filesystem under a configured upload directory, defaulting to `backend/uploads/reports`.
- PostgreSQL stores report metadata and server-side file paths; binary report content is not stored in PostgreSQL.
- The MVP accepts PDF, DOC, and DOCX files with a maximum size of 10 MB per upload.
- Student upload endpoints accept only report types `progress` and `final`.
- Replacing a report updates the existing `(student_id, type)` report row, preserves `first_uploaded_at`, and updates `uploaded_at` and file metadata.
- Students cannot upload any report before a responsible teacher has been assigned.
- Replacing the final report before finalization clears any existing non-finalized `final_grade`.
- Students cannot upload or replace reports after their assignment record is finalized.
- Admins can download all reports. Teachers can download reports only for assigned students. Students can download only their own reports if download is implemented in the student UI.

## 7. Database Design

### `users`

Account table for authentication and role authorization.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `bigserial` | Primary key |
| `username` | `text` | Unique login name |
| `password_hash` | `text` | Hashed password only |
| `role` | `text` | `admin`, `teacher`, or `student` |
| `is_active` | `boolean` | Allows accounts to be disabled |
| `created_at` | `timestamptz` | Account creation time |
| `updated_at` | `timestamptz` | Account update time |

Business rules:

- All roles share the same `users` table.
- The demo admin account is a seeded `users` row with `role = admin`.
- Student and teacher imports supply plaintext `password` values that are hashed into `password_hash` before insert.

### `sessions`

Database-backed login sessions for HttpOnly cookie authentication.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `bigserial` | Primary key |
| `user_id` | `bigint` | Reference to `users.id` |
| `token_hash` | `text` | Unique hash of the random session token |
| `expires_at` | `timestamptz` | Session expiry time |
| `created_at` | `timestamptz` | Session creation time |
| `last_seen_at` | `timestamptz` | Last authenticated request time |

Constraints:

- `unique(token_hash)`
- `expires_at > created_at`

Business rules:

- Store only `token_hash`, never the raw session token.
- Reject sessions when expired, missing, deleted, or linked to an inactive user.
- Logout removes the active session row.

### `students`

Student business profile.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `bigserial` | Primary key |
| `user_id` | `bigint` | Unique reference to `users.id` |
| `student_number` | `text` | Unique student identifier |
| `name` | `text` | Student display name |
| `email` | `text` | Optional, unique when present |
| `program` | `text` | Optional program/course |

### `teachers`

Teacher business profile.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `bigserial` | Primary key |
| `user_id` | `bigint` | Unique reference to `users.id` |
| `staff_number` | `text` | Optional unique staff identifier |
| `name` | `text` | Teacher display name |
| `email` | `text` | Optional, unique when present |
| `department` | `text` | Optional department |

### `assignments`

Responsible teacher assignment and final grading record.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `bigserial` | Primary key |
| `student_id` | `bigint` | Unique reference to `students.id` |
| `teacher_id` | `bigint` | Responsible teacher reference |
| `final_grade` | `numeric(5,2)` | Nullable until graded, range 0-100 |
| `is_finalized` | `boolean` | Locks report replacement and grade changes |
| `finalized_at` | `timestamptz` | Required when finalized |

Business rules:

- One student has at most one active responsible teacher in the MVP.
- Only the assigned teacher can grade and finalize the student.
- The API allows grading only after the student's final report exists.
- Finalization requires a final report, `final_grade`, and `finalized_at`.
- Reassigning a non-finalized student to a different teacher preserves the current `final_grade` value.
- The database enforces the `final_grade` and `finalized_at` parts; the API enforces the final-report requirement.

### `reports`

Current report file metadata. The MVP stores one current progress report and one current final report per student.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `bigserial` | Primary key |
| `student_id` | `bigint` | Reference to `students.id` |
| `type` | `text` | `progress` or `final` |
| `original_name` | `text` | Original uploaded filename |
| `stored_name` | `text` | Server-side stored filename |
| `file_path` | `text` | Server-side file path |
| `mime_type` | `text` | Uploaded file MIME type |
| `file_size` | `bigint` | Uploaded file size in bytes |
| `first_uploaded_at` | `timestamptz` | First submission time, used for late-submission checks |
| `uploaded_at` | `timestamptz` | Latest upload or replacement time |

Constraints:

- `unique(student_id, type)`
- `uploaded_at >= first_uploaded_at`

## 8. Status Rules

Status is derived from data instead of stored as a separate field.

| Derived Status | Rule |
| --- | --- |
| Unassigned | No assignment exists |
| Assigned | Assignment exists |
| Progress uploaded | Progress report exists |
| Final uploaded | Final report exists |
| Ready to grade | Final report exists and record is not finalized |
| Finalized | `assignments.is_finalized = true` |

Late-submission checks compare `reports.first_uploaded_at` with the configured deadline for each report type. The MVP may show the timestamp first and add deadline configuration later.

Finalized records are locked for these actions:

- Student report upload or replacement.
- Teacher grade update.
- Teacher finalization retry.
- Admin reassignment.

## 9. Out Of Scope For MVP

- Public registration.
- Multiple report versions.
- Multiple graders or second marking.
- Rubric-based grading.
- Email notifications.
- Student appeals.
- PDF preview.
- Cloud file storage.
- Free-text search across admin and teacher tables.

## 10. Demo Flow

1. Run `db:reset` to clear prior demo data, delete uploaded reports, rerun migrations, and seed the admin account.
2. Admin logs in with the seeded credentials.
3. Admin imports the teacher CSV.
4. Admin imports the student CSV.
5. Admin assigns students to responsible teachers.
6. Student logs in with the imported initial password and uploads the progress report.
7. Student replaces the progress report to demonstrate modification.
8. Student uploads the final report.
9. Teacher logs in with the imported initial password and sees assigned students.
10. Teacher enters the final grade and finalizes the record.
11. Admin overview shows teacher assignment, report statuses, final grade, and finalized status.
