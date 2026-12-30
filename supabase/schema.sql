-- ============================================================================
-- Escuela Serafín Cedeño · Esquema para Supabase (PostgreSQL)
-- ----------------------------------------------------------------------------
-- Ejecuta TODO este archivo una sola vez en: Supabase → SQL Editor → New query.
-- Es idempotente: puedes volver a ejecutarlo sin borrar datos.
--
-- Roles:
--   director : acceso total (estudiantes, asistencia, actividades, incidencias,
--              reportes, configuración, respaldos, usuarios y nube).
--   docente  : solo asistencia, incidencias, actividades y reportes de SU grado
--              (profiles.grade). No puede ver estudiantes de otros grados ni
--              modificar la configuración.
--
-- Sincronización offline-first:
--   Cada tabla sincronizada tiene una columna `rev` que un trigger asigna con
--   una secuencia global. La app descarga solo lo que tiene rev mayor a su
--   cursor. Las bajas son lógicas (deleted_at) para propagarlas a los equipos.
-- ============================================================================

-- 1) Secuencia global de revisión y tablas -----------------------------------

create sequence if not exists public.sync_seq;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'docente' check (role in ('director', 'docente')),
  grade text,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_settings (
  id int primary key check (id = 1),
  data jsonb not null default '{}'::jsonb,
  rev bigint not null default nextval('public.sync_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_by uuid
);

create table if not exists public.students (
  id text primary key,
  name text not null,
  grade text not null,
  group_name text not null default '',
  sex text not null default '',
  guardian text not null default '',
  phone text not null default '',
  status text not null default 'activo' check (status in ('activo', 'inactivo')),
  notes text not null default '',
  rev bigint not null default nextval('public.sync_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_by uuid default auth.uid(),
  updated_by uuid
);

create table if not exists public.attendance (
  id text primary key,
  date date not null,
  student_id text not null,
  status text not null check (status in ('presente', 'tarde', 'ausente', 'justificado')),
  rev bigint not null default nextval('public.sync_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_by uuid default auth.uid(),
  updated_by uuid,
  constraint attendance_date_student_unique unique (date, student_id)
);

create table if not exists public.incidents (
  id text primary key,
  date date not null,
  student_id text,
  grade text,
  student_name text not null default '',
  type text not null default 'Otro',
  severity text not null default 'Media',
  description text not null default '',
  follow_up text not null default '',
  rev bigint not null default nextval('public.sync_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_by uuid default auth.uid(),
  updated_by uuid
);

create table if not exists public.activities (
  id text primary key,
  name text not null,
  start_date date not null,
  end_date date,
  report_month text not null,
  modality text not null default '',
  accreditation text not null default '',
  type text not null default '',
  tutors text not null default '',
  mode text not null default 'students' check (mode in ('students', 'manual')),
  student_ids text[] not null default '{}',
  counts jsonb not null default '{}'::jsonb,
  rev bigint not null default nextval('public.sync_seq'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_by uuid default auth.uid(),
  updated_by uuid
);

create index if not exists idx_students_rev on public.students (rev);
create index if not exists idx_students_grade on public.students (grade);
create index if not exists idx_attendance_rev on public.attendance (rev);
create index if not exists idx_attendance_student on public.attendance (student_id);
create index if not exists idx_attendance_date on public.attendance (date);
create index if not exists idx_incidents_rev on public.incidents (rev);
create index if not exists idx_incidents_grade on public.incidents (grade);
create index if not exists idx_activities_rev on public.activities (rev);
create index if not exists idx_activities_month on public.activities (report_month);
create index if not exists idx_settings_rev on public.school_settings (rev);

-- 2) Triggers de revisión (rev / updated_at / auditoría) --------------------

create or replace function public.sync_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.rev := nextval('public.sync_seq');
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  elsif new.created_by is null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_touch_settings on public.school_settings;
create trigger trg_sync_touch_settings before insert or update on public.school_settings
  for each row execute function public.sync_touch();

drop trigger if exists trg_sync_touch_students on public.students;
create trigger trg_sync_touch_students before insert or update on public.students
  for each row execute function public.sync_touch();

drop trigger if exists trg_sync_touch_attendance on public.attendance;
create trigger trg_sync_touch_attendance before insert or update on public.attendance
  for each row execute function public.sync_touch();

drop trigger if exists trg_sync_touch_incidents on public.incidents;
create trigger trg_sync_touch_incidents before insert or update on public.incidents
  for each row execute function public.sync_touch();

drop trigger if exists trg_sync_touch_activities on public.activities;
create trigger trg_sync_touch_activities before insert or update on public.activities
  for each row execute function public.sync_touch();

-- 3) Perfiles: alta automática al crear usuario en Auth ----------------------
--    Los usuarios nuevos quedan INACTIVOS y sin grado hasta que un director
--    los active y les asigne un grado desde Configuración → Nube y usuarios.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, grade, active)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'docente',
    null,
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfiles para usuarios que ya existían antes de ejecutar este script.
insert into public.profiles (id, email, full_name, active)
select u.id, coalesce(u.email, ''), coalesce(u.raw_user_meta_data ->> 'full_name', ''), false
from auth.users u
on conflict (id) do nothing;

create or replace function public.touch_profile()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_touch_profile on public.profiles;
create trigger trg_touch_profile before update on public.profiles
  for each row execute function public.touch_profile();

-- No se puede dejar la escuela sin ningún director activo.
create or replace function public.protect_last_director()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role = 'director' and old.active and (new.role <> 'director' or new.active = false) then
    if not exists (select 1 from public.profiles where id <> old.id and role = 'director' and active) then
      raise exception 'Debe existir al menos un director activo.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_last_director on public.profiles;
create trigger trg_protect_last_director before update on public.profiles
  for each row execute function public.protect_last_director();

-- 4) Funciones auxiliares para las políticas RLS ----------------------------

create or replace function public.is_active_user()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create or replace function public.my_role()
returns text
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active;
$$;

create or replace function public.my_grade()
returns text
language sql stable security definer set search_path = public
as $$
  select grade from public.profiles where id = auth.uid() and active;
$$;

create or replace function public.is_director()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.my_role() = 'director', false);
$$;

-- Un docente solo accede a estudiantes de su grado; el director a todos.
create or replace function public.can_access_student(sid text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_director()
      or exists (
        select 1 from public.students s
        where s.id = sid and s.grade = public.my_grade()
      );
$$;

-- 5) Row Level Security ------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.school_settings enable row level security;
alter table public.students enable row level security;
alter table public.attendance enable row level security;
alter table public.incidents enable row level security;
alter table public.activities enable row level security;

-- profiles: cada usuario ve su perfil; el director ve y edita todos.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_director());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (public.is_director())
  with check (public.is_director());

-- school_settings: todos los usuarios activos leen; solo el director escribe.
drop policy if exists settings_select on public.school_settings;
create policy settings_select on public.school_settings
  for select to authenticated
  using (public.is_active_user());

drop policy if exists settings_insert on public.school_settings;
create policy settings_insert on public.school_settings
  for insert to authenticated
  with check (public.is_director());

drop policy if exists settings_update on public.school_settings;
create policy settings_update on public.school_settings
  for update to authenticated
  using (public.is_director())
  with check (public.is_director());

-- students: el docente solo ve los de su grado; solo el director modifica.
drop policy if exists students_select on public.students;
create policy students_select on public.students
  for select to authenticated
  using (public.is_director() or (public.is_active_user() and grade = public.my_grade()));

drop policy if exists students_insert on public.students;
create policy students_insert on public.students
  for insert to authenticated
  with check (public.is_director());

drop policy if exists students_update on public.students;
create policy students_update on public.students
  for update to authenticated
  using (public.is_director())
  with check (public.is_director());

drop policy if exists students_delete on public.students;
create policy students_delete on public.students
  for delete to authenticated
  using (public.is_director());

-- attendance: director todo; docente solo registros de estudiantes de su grado.
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance
  for select to authenticated
  using (public.can_access_student(student_id));

drop policy if exists attendance_insert on public.attendance;
create policy attendance_insert on public.attendance
  for insert to authenticated
  with check (public.can_access_student(student_id));

drop policy if exists attendance_update on public.attendance;
create policy attendance_update on public.attendance
  for update to authenticated
  using (public.can_access_student(student_id))
  with check (public.can_access_student(student_id));

drop policy if exists attendance_delete on public.attendance;
create policy attendance_delete on public.attendance
  for delete to authenticated
  using (public.can_access_student(student_id));

-- incidents: director todo; docente las de su grado o las generales que él creó.
drop policy if exists incidents_select on public.incidents;
create policy incidents_select on public.incidents
  for select to authenticated
  using (
    public.is_director()
    or (public.is_active_user() and (grade = public.my_grade() or (student_id is null and created_by = auth.uid())))
  );

drop policy if exists incidents_insert on public.incidents;
create policy incidents_insert on public.incidents
  for insert to authenticated
  with check (
    public.is_director()
    or (public.is_active_user() and (grade = public.my_grade() or (student_id is null and created_by = auth.uid())))
  );

drop policy if exists incidents_update on public.incidents;
create policy incidents_update on public.incidents
  for update to authenticated
  using (
    public.is_director()
    or (public.is_active_user() and (grade = public.my_grade() or (student_id is null and created_by = auth.uid())))
  )
  with check (
    public.is_director()
    or (public.is_active_user() and (grade = public.my_grade() or (student_id is null and created_by = auth.uid())))
  );

drop policy if exists incidents_delete on public.incidents;
create policy incidents_delete on public.incidents
  for delete to authenticated
  using (
    public.is_director()
    or (public.is_active_user() and (grade = public.my_grade() or (student_id is null and created_by = auth.uid())))
  );

-- activities: todos los activos leen; docente crea/edita/elimina solo las suyas.
drop policy if exists activities_select on public.activities;
create policy activities_select on public.activities
  for select to authenticated
  using (public.is_active_user());

drop policy if exists activities_insert on public.activities;
create policy activities_insert on public.activities
  for insert to authenticated
  with check (public.is_active_user() and (public.is_director() or created_by = auth.uid()));

drop policy if exists activities_update on public.activities;
create policy activities_update on public.activities
  for update to authenticated
  using (public.is_director() or (public.is_active_user() and created_by = auth.uid()))
  with check (public.is_director() or (public.is_active_user() and created_by = auth.uid()));

drop policy if exists activities_delete on public.activities;
create policy activities_delete on public.activities
  for delete to authenticated
  using (public.is_director() or (public.is_active_user() and created_by = auth.uid()));

-- 6) Permisos (GRANT) --------------------------------------------------------

revoke all on public.profiles, public.school_settings, public.students,
  public.attendance, public.incidents, public.activities from anon;

grant select, insert, update, delete on public.profiles, public.school_settings,
  public.students, public.attendance, public.incidents, public.activities to authenticated;

grant usage, select on sequence public.sync_seq to authenticated;

grant execute on function public.is_active_user() to authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.my_grade() to authenticated;
grant execute on function public.is_director() to authenticated;
grant execute on function public.can_access_student(text) to authenticated;

-- 7) Primer director ---------------------------------------------------------
-- Después de crear tu usuario en Supabase (Authentication → Users → Add user),
-- ejecuta esta línea con tu correo para convertirlo en director activo:
--
--   update public.profiles
--   set role = 'director', grade = null, active = true
--   where email = 'correo-del-director@ejemplo.com';
--
-- Los demás docentes se pueden crear desde la app (Configuración → Nube y
-- usuarios) o en Authentication → Users; quedan inactivos hasta que el director
-- les asigne rol, grado y los active.
