# Dissertation Management MVP

Vue 3 frontend, Node.js/Express backend, and PostgreSQL-backed dissertation workflow MVP.

## Requirements

- Node.js 20+
- npm 9+
- Docker and Docker Compose

## Setup

```sh
npm install
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
npm run db:up
npm run db:reset
npm run dev
```

Frontend: `http://localhost:5173`

Backend: `http://localhost:3000`

Seeded admin defaults:

- `SEED_ADMIN_USERNAME=admin`
- `SEED_ADMIN_PASSWORD=admin123456`

## What The MVP Includes

- Session auth with HttpOnly cookie `dms_session` stored as a hashed token in PostgreSQL.
- Admin CSV import for teachers and students.
- Admin student manual entry UI that submits through the same student CSV import API path.
- Admin assignment management and overview stats/status table.
- Student progress/final report upload and replacement with finalized locking.
- Teacher download, final grade entry, and finalization.
- `db:reset` that clears application tables, recreates schema, resets uploads, and reseeds the admin account.

## Key Scripts

- `npm run dev` starts backend and frontend development servers.
- `npm run build` builds the frontend.
- `npm run start` starts the backend API.
- `npm run db:up` starts PostgreSQL.
- `npm run db:down` stops PostgreSQL.
- `npm run db:migrate` runs ordered SQL migrations.
- `npm run db:reset` drops/recreates the public schema, reruns migrations, resets uploaded reports, and seeds the admin account.

## Environment Notes

Current code uses these backend env vars in addition to `DATABASE_URL`, `PORT`, and `CORS_ORIGIN`:

- `SEED_ADMIN_USERNAME`
- `SEED_ADMIN_PASSWORD`
- `UPLOAD_DIR` optional, defaults to `backend/uploads/reports`

Frontend requests must use `credentials: 'include'`, and the backend CORS origin must match the frontend origin for cookie auth to work in development.

## Demo Flow

1. Run `npm run db:reset`.
2. Log in as the seeded admin.
3. Import teachers from CSV.
4. Import students from CSV or use the manual student table entry UI.
5. Assign students to teachers.
6. Log in as a student and upload progress/final reports.
7. Log in as the assigned teacher, enter the final grade, and finalize the record.
8. Return to admin overview to verify statuses, timestamps, grade, and finalized lock.

## Validation

Useful checks:

```sh
curl http://localhost:3000/health
curl http://localhost:3000/health/db
npm run build
```

If `npm run db:up` cannot pull `postgres:16-alpine`, check Docker network or proxy settings and retry.
