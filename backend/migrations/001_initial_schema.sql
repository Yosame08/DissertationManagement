create table if not exists users (
  id bigserial primary key,
  username text not null unique,
  password_hash text not null,
  role text not null check (role in ('admin', 'teacher', 'student')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists students (
  id bigserial primary key,
  user_id bigint not null unique references users(id) on delete cascade,
  student_number text not null unique,
  name text not null,
  email text unique,
  program text
);

create table if not exists teachers (
  id bigserial primary key,
  user_id bigint not null unique references users(id) on delete cascade,
  staff_number text unique,
  name text not null,
  email text unique,
  department text
);

create table if not exists assignments (
  id bigserial primary key,
  student_id bigint not null unique references students(id) on delete cascade,
  teacher_id bigint not null references teachers(id) on delete restrict,
  final_grade numeric(5, 2) check (final_grade >= 0 and final_grade <= 100),
  is_finalized boolean not null default false,
  finalized_at timestamptz,
  constraint finalized_requires_grade check (
    is_finalized = false or final_grade is not null
  ),
  constraint finalized_requires_time check (
    is_finalized = false or finalized_at is not null
  )
);

create table if not exists reports (
  id bigserial primary key,
  student_id bigint not null references students(id) on delete cascade,
  type text not null check (type in ('progress', 'final')),
  original_name text not null,
  stored_name text not null,
  file_path text not null,
  mime_type text,
  file_size bigint not null check (file_size >= 0),
  first_uploaded_at timestamptz not null default now(),
  uploaded_at timestamptz not null default now(),
  unique (student_id, type),
  constraint upload_order check (uploaded_at >= first_uploaded_at)
);

create index if not exists students_user_id_idx on students(user_id);
create index if not exists teachers_user_id_idx on teachers(user_id);
create index if not exists assignments_teacher_id_idx on assignments(teacher_id);
create index if not exists reports_student_id_idx on reports(student_id);
