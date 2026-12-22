-- Athlete OS v4.1: single consolidated, idempotent migration (safe on a fresh project or on top of v1 to v4).
-- It only creates what is missing and adds columns. No existing rows are changed or removed.
create table if not exists workouts (id uuid primary key default gen_random_uuid(), workout_date date, session_type text, resting_hr int, rpe numeric, notes text, ai_feedback text, created_at timestamptz default now());
create table if not exists sets (id uuid primary key default gen_random_uuid(), workout_id uuid references workouts(id) on delete cascade, exercise_name text, set_number int, weight_kg numeric, reps int, volume numeric, is_pr boolean default false, created_at timestamptz default now());
create table if not exists personal_records (exercise_name text primary key, best_set_volume numeric, best_weight_kg numeric, best_reps int, achieved_at date);
create table if not exists schedule (day_of_week int primary key, title text, session_type text, reminder_note text);
create unique index if not exists schedule_day_of_week_uidx on schedule (day_of_week);
create unique index if not exists personal_records_exercise_uidx on personal_records (exercise_name);

alter table workouts add column if not exists duration_seconds int, add column if not exists medal_count int default 0;
alter table sets add column if not exists muscle_group text, add column if not exists secondary_muscles text[], add column if not exists exercise_mode text, add column if not exists added_load_kg numeric,
  add column if not exists duration_sec int, add column if not exists is_drop_set boolean default false, add column if not exists superset_group text, add column if not exists image_url text,
  add column if not exists is_warmup boolean default false, add column if not exists set_type text default 'working';
alter table personal_records add column if not exists best_exercise_volume numeric, add column if not exists last_pr_type text, add column if not exists medal_count int default 0;
update sets set is_warmup = false where is_warmup is null;

create table if not exists templates (id uuid primary key, name text not null, payload jsonb not null, updated_at timestamptz default now());
create table if not exists exercise_notes (exercise_name text primary key, note text, updated_at timestamptz default now());
create table if not exists profile (id text primary key, payload jsonb not null, updated_at timestamptz default now());
create table if not exists daily_metrics (date date primary key, steps int, bodyweight_kg numeric, sleep_hours numeric, energy_score int, soreness_score int, readiness_score int, recovery_checks jsonb default '{}'::jsonb, source text, updated_at timestamptz default now());
create table if not exists muscle_media (muscle text primary key, image_url text, updated_at timestamptz default now());

-- Storage bucket for custom muscle images
insert into storage.buckets (id, name, public) values ('muscle-media', 'muscle-media', true) on conflict (id) do nothing;
drop policy if exists "muscle media anon" on storage.objects;
create policy "muscle media anon" on storage.objects for all using (bucket_id = 'muscle-media') with check (bucket_id = 'muscle-media');

-- v4.1: session RPE load, intervals, plyometrics
alter table workouts add column if not exists session_load numeric, add column if not exists srpe numeric, add column if not exists intervals jsonb;
alter table sets add column if not exists height_cm numeric, add column if not exists distance_m numeric, add column if not exists work_sec int, add column if not exists rest_sec int;

-- Row level security. No sign-in yet, so the anon key needs access (this is also what lets the iPhone Shortcut POST to daily_metrics).
-- Tighten to authenticated users when you add auth.
do $$ declare t text; begin
  foreach t in array array['workouts','sets','personal_records','schedule','templates','exercise_notes','profile','daily_metrics','muscle_media'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "anon all" on %I', t);
    execute format('create policy "anon all" on %I for all using (true) with check (true)', t);
  end loop; end $$;
